"use client";
import { useEffect, useState, useRef, createContext, useContext, useCallback } from "react";
import { descargaTerminada, reintentarDescargaNormal, motivoDescarga } from "../utils/estado-descarga.cjs";
import { rechazadasDe } from "../utils/versionesRechazadas";
import { guardarAudioConProgreso } from "../utils/guardarAudioConProgreso.cjs";

const STORAGE_KEY = "aura_dl_queue_v1";

/* Cola de descargas en segundo plano.
   - Las canciones se encolan en localStorage, así sobreviven a recargas.
   - Se procesan en serie (una a la vez) para no saturar la Mac.
   - Cada track completa dispara una notificación del navegador.
   - El spotify/page.js llama a enqueueAlbum(...) cuando el usuario favorita
     un álbum; la cola corre aunque el usuario navegue a /profile. */

const DownloadContext = createContext(null);

async function ensureNotificationPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) return "denied";
  if (Notification.permission === "granted" || Notification.permission === "denied") return Notification.permission;
  try { return await Notification.requestPermission(); } catch { return "denied"; }
}

function notifyBrowser(title, body, icon) {
  if (typeof window === "undefined" || !("Notification" in window) || Notification.permission !== "granted") return;
  try { new Notification(title, { body, icon: icon || "/icon-192.png", badge: "/icon-192.png" }); } catch {}
}

export function DownloadProvider({ children }) {
  const [queue, setQueue] = useState([]);
  const [running, setRunning] = useState(false);
  const activeRef = useRef(null);

  // Hidratamos desde localStorage una vez al montar: las descargas pendientes
  // se reanudan solas, aunque el usuario recargue la página.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (Array.isArray(saved)) {
          /* Si la app se cerró a mitad de una descarga, el item quedaba en
             "downloading" para siempre y el procesador solo toma "pending":
             la canción desaparecía de la cola sin bajarse. Lo devolvemos
             a pending para que se reanude solo. Las reparaciones que
             fallaron también se reintentan en cada apertura. */
          setQueue(saved
            .filter(t => t.status !== "done")
            .map(t => (t.status === "downloading" || (t.repair && t.status === "failed"))
              ? { ...t, status: "pending", progreso: null, fase: null } : t));
        }
      }
    } catch {}
    ensureNotificationPermission();
  }, []);

  /* ── AUTO-REPARACIÓN ────────────────────────────────────────────
     El talón de Aquiles era este: si la Mac tardaba más que la espera
     de la app, la canción quedaba guardada como "YouTube" PARA SIEMPRE,
     aunque la Mac terminara de bajarla 30 segundos después.
     Ahora, al abrir la app (y cada 5 minutos), buscamos las canciones
     sin archivo y las reencolamos. Como la Mac casi siempre ya las
     tiene, el primer pedido responde al instante y pasan a OFF. */
  const autoRepair = useCallback(() => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    let candidatos = [];
    try {
      const saved = JSON.parse(localStorage.getItem("ml_mp3") || "{}");
      const vistos = new Set();
      for (const [key, e] of Object.entries(saved)) {
        if (!e || e.audio_url || e.online_only) continue;    // online_only no se repara como offline
        if (!e.video_id && !e.title && !e.name) continue;     // entrada vacía
        if ((e.intentos_repair || 0) >= 5) continue;           // imposible: no insistir
        /* Agrupamos por artista+nombre (no por video): la misma canción
           guardada bajo 2 claves con video_id distinto generaba DOS
           reparaciones duplicadas en la cola. */
        const grupo = (((e.artist || "") + "|" + (e.name || e.title || "")).toLowerCase().trim()) || e.video_id || key;
        if (vistos.has(grupo)) continue;
        vistos.add(grupo);
        candidatos.push({ key, e });
      }
    } catch { return; }
    if (!candidatos.length) {
      // Las tareas normales también se deben reintentar si la biblioteca
      // no tiene candidatas para auto-reparación.
      setQueue(prev => prev.map(reintentarDescargaNormal));
      return;
    }
    setQueue(prev => {
      /* Limpieza + reintentos automáticos en cada ciclo:
         - reparaciones cuya canción YA tiene archivo → terminadas
           (antes se quedaban en "esperando…" aunque la canción ya
           estuviera en OFF)
         - reparaciones fallidas → vuelven a pending
         - descargas normales fallidas → hasta 4 reintentos */
      let mp3sNow = {};
      try { mp3sNow = JSON.parse(localStorage.getItem("ml_mp3") || "{}"); } catch {}
      const yaTieneAudio = (t) => {
        const e = mp3sNow[String(t.key)];
        return Boolean(e && e.audio_url);
      };
      const base = prev.map(t => {
        if (t.repair && t.status !== "done" && yaTieneAudio(t)) return { ...t, status: "done", savedAt: Date.now() };
        if (t.status !== "failed") return t;
        if (t.repair) return { ...t, status: "pending" };
        return reintentarDescargaNormal(t);
      });
      const enCola = new Set(base.filter(t => t.status !== "done").map(t => t.key));
      const enColaNombre = new Set(base.filter(t => t.status !== "done")
        .map(t => ((t.name || "") + "|" + (t.artist || "")).toLowerCase()).filter(n => n !== "|"));
      const nuevos = [];
      for (const { key, e } of candidatos.slice(0, 6)) {
        if (enCola.has(key)) continue;
        const nombreCand = ((e.name || "") + "|" + (e.artist || "")).toLowerCase();
        if (nombreCand !== "|" && enColaNombre.has(nombreCand)) continue;
        nuevos.push({
          id: `fix_${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${nuevos.length}`,
          key,
          name: e.name || e.title || key,
          artist: e.artist || "",
          cover: e.cover || "",
          duration_ms: e.duration_ms || null,
          /* Con el video exacto no hace falta volver a buscar en YouTube,
             y la Mac lo encuentra en su caché por id. */
          video_id: e.video_id || "",
          query: (e.artist && e.name) ? "" : (/^\d+$/.test(key) ? (e.title || "") : key),
          repair: true,
          status: "pending",
          savedAt: Date.now(),
        });
      }
      const resultado = nuevos.length ? [...base, ...nuevos] : base;
      return resultado;
    });
  }, []);

  useEffect(() => {
    const t0 = setTimeout(autoRepair, 8000);                    // al abrir
    const cada = setInterval(autoRepair, 5 * 60 * 1000);        // y cada 5 min
    const alVolver = () => { if (navigator.onLine) autoRepair(); };
    window.addEventListener("online", alVolver);
    return () => { clearTimeout(t0); clearInterval(cada); window.removeEventListener("online", alVolver); };
  }, [autoRepair]);

  // Cada vez que cambia la cola la persistimos.
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(queue)); } catch {}
  }, [queue]);

  // Procesador principal: si hay un pendiente y nada está corriendo, lo toma.
  useEffect(() => {
    if (running) return;
    const siguiente = queue.find(t => t.status === "pending");
    if (!siguiente) return;
    setRunning(true);
    activeRef.current = siguiente.id;
    (async () => {
      try {
        await processOne(siguiente, queue, setQueue);
      } catch {
        setQueue(prev => prev.map(t => t.id === siguiente.id ? { ...t, status: "failed", error: "No se pudo completar la descarga" } : t));
      } finally {
        activeRef.current = null;
        setRunning(false);
      }
    })();
  }, [queue, running]);

  const enqueueAlbum = useCallback((albumName, tracks) => {
    if (!tracks || !tracks.length) return;
    setQueue(prev => {
      const existing = new Set(prev.filter(t => t.status !== "done" && t.status !== "failed").map(t => String(t.key)));
      const nuevos = tracks
        .filter(t => !existing.has(String(t.key)))
        .map((t, i) => ({
          id: `dl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${i}`,
          key: t.key,
          name: t.name,
          artist: t.artist,
          cover: t.cover,
          duration_ms: t.duration_ms || null,
          album_id: t.album_id || "",
          album_name: t.album_name || "",
          /* Video EXACTO (resultados de YT Music): la Mac baja ese id
             sin volver a buscar → cero errores de "bajó otra versión". */
          video_id: t.video_id || "",
          source: t.source || "",
          ytmusic: Boolean(t.ytmusic || t.source === "ytmusic"),
          /* Descarga que pertenece a una playlist: NO aparece en
             Mi música → Descargadas (vive dentro de la playlist). */
          solo_playlist: Boolean(t.solo_playlist),
          online_only: Boolean(t.online_only),
          status: "pending",
          savedAt: Date.now() + i,
        }));
      if (nuevos.length === 0) return prev;
      ensureNotificationPermission();
      const nuevosKeys = new Set(nuevos.map(t => String(t.key)));
      return [...prev.filter(t => !(nuevosKeys.has(String(t.key)) && (t.status === "done" || t.status === "failed"))), ...nuevos];
    });
  }, []);

  const clearDone = useCallback(() => {
    setQueue(prev => prev.filter(t => t.status !== "done"));
  }, []);

  /* Cuando el usuario borra una canción de sus descargas, sacamos de la
     cola cualquier item con sus claves (incluidas reparaciones): antes
     una reparación pendiente podía "resucitar" la canción borrada. */
  const removeByKeys = useCallback((keys) => {
    const set = new Set((keys || []).map(String));
    setQueue(prev => prev.filter(t => !set.has(String(t.key))));
  }, []);

  const cancelById = useCallback((id) => {
    setQueue(prev => prev.filter(t => t.id !== id));
  }, []);

  return (
    <DownloadContext.Provider value={{ queue, enqueueAlbum, clearDone, removeByKeys, cancelById, running }}>
      {children}
    </DownloadContext.Provider>
  );
}

async function processOne(track, currentQueue, setQueue) {
  const sq = ((track.artist + " " + track.name).trim() || track.query || String(track.key || "")).trim();

  /* Reparación que ya no hace falta: si la canción ya tiene archivo
     (el usuario la re-descargó a mano con ⟳, u otro item duplicado la
     completó), la marcamos lista al instante en vez de dejarla en
     "esperando…" media hora. */
  if (track.repair) {
    try {
      const ya = JSON.parse(localStorage.getItem("ml_mp3") || "{}");
      const e = ya[String(track.key)] || (sq ? ya[sq] : null);
      if (e && e.audio_url) {
        setQueue(prev => prev.map(t => t.id === track.id ? { ...t, status: "done", savedAt: Date.now() } : t));
        return;
      }
    } catch {}
  }

  setQueue(prev => prev.map(t => t.id === track.id ? { ...t, status: "downloading", progreso: null, fase: "preparando" } : t));
  const params = new URLSearchParams();
  params.set("q", sq);
  params.set("track_key", String(track.key || sq).slice(0, 300));
  /* Reparación: ya sabemos el video exacto → Vercel no busca en YouTube
     y la Mac lo encuentra en su caché por id. Respuesta casi instantánea.
     PERO: si ese video ya falló 2 veces, lo soltamos y dejamos que se
     busque uno nuevo de cero (el video guardado puede estar roto/DRM y
     con él la reparación ciclaba "esperando→bajando→esperando"). */
  let intentosPrevios = 0;
  try {
    const s = JSON.parse(localStorage.getItem("ml_mp3") || "{}");
    intentosPrevios = (s[String(track.key)]?.intentos_repair || s[sq]?.intentos_repair || 0);
  } catch {}
  const rechazadas = rechazadasDe(track.artist, track.name);
  if (rechazadas.length) params.set("excluir", rechazadas.join(","));
  if (track.video_id && !rechazadas.includes(track.video_id) && !(track.repair && intentosPrevios >= 2)) params.set("v", track.video_id);
  // Duracion real (de iTunes, en segundos) para que el filtro de YouTube
  // busque una version de longitud similar y NO un live/mashup de 7-8 min.
  if (track.duration_ms) {
    params.set("expected_duration", Math.round(track.duration_ms / 1000));
  }
  // Artista (de iTunes) para que el filtro EXIJA un canal del artista, no un
  // karaoke/tribute de otro subiendo la misma cancion con titulo parecido.
  if (track.artist) {
    params.set("expected_artist", track.artist);
  }
  // Titulo esperado de iTunes para que el filtro descarte videos de 'otra
  // cancion con nombre parecido'. Si mas de la mitad de las palabras
  // significativas del titulo no aparecen en el titulo del video -> descartado.
  if (track.name) {
    params.set("expected_song", track.name);
  }
  /* La Mac baja la canción en segundo plano y el server responde
     "pendiente" mientras tanto. Reintentamos cada 10 s hasta que el
     archivo esté listo (o nos rendimos tras ~2 minutos y queda como
     reproducción por YouTube). En los reintentos mandamos v=<video_id>
     para que Vercel no repita la búsqueda de YouTube.

     Importante: si el fetch en sí revienta (iOS congeló la app un
     segundo, parpadeó el wifi), NO abortamos la descarga: contamos ese
     intento como "pendiente" y seguimos. Antes cualquier parpadeo de
     red marcaba la canción como fallida para siempre. */
  const MAX_REINTENTOS = track.online_only ? 2 : 12;
  let data = {};
  let httpStatus = null;
  for (let intento = 0; intento < MAX_REINTENTOS; intento++) {
    try {
      const res = await fetch("/api/download-mp3?" + params.toString());
      httpStatus = res.status;
      data = await res.json().catch(() => ({}));
    } catch { httpStatus = null; data = { ...data, pendiente: true }; }
    if (data.audio_url || !data.pendiente) break;
    if (data.video_id && !params.get("v")) params.set("v", data.video_id);
    await new Promise((r) => setTimeout(r, 10000));
  }

  let puedeGuardarOffline = true;
  try {
    const ar = await fetch("/api/pagos/acceso", { cache: "no-store" });
    const acceso = await ar.json();

    if (ar.ok && !acceso.ilimitado) {
      const mp3s = JSON.parse(localStorage.getItem("ml_mp3") || "{}");
      const unicas = new Set(
        Object.values(mp3s)
          .filter(x => x?.audio_url)
          .map(x => x.video_id || `${(x.artist || "").toLowerCase()}|${(x.name || "").toLowerCase()}`)
      );
      const servidor = Number(acceso.offline_count) || 0;
      puedeGuardarOffline = Math.max(unicas.size, servidor) < 50;
    }
  } catch {}

  let guardadoOffline = false;
  if (data.audio_url && puedeGuardarOffline && !track.online_only && "caches" in window) {
    try {
      /* CACHE-BUSTING: le agregamos un parámetro único a la URL. Con URL
         nueva, NINGÚN caché viejo (el del service worker anterior o el
         caché HTTP de Safari, que guardaba los audios corruptos hasta
         por un año) puede resucitar la copia con ruido. */
      data.audio_url += (data.audio_url.includes("?") ? "&" : "?") + "r=" + Date.now();
      const c = await caches.open("ml-saved-v1");
      try { await c.delete(data.audio_url); } catch {}
      // La copia de red es distinta de la clave final: el service worker
      // deja pasar su stream, pero el audio guardado conserva Range/offline.
      const transferencia = new URL(data.audio_url, window.location.href);
      transferencia.searchParams.set("aura-transferencia", "1");
      setQueue(prev => prev.map(t => t.id === track.id ? { ...t, fase: "guardando", progreso: null } : t));
      const r = await fetch(transferencia.toString(), { headers: { Accept: "audio/*,*/*" }, cache: "no-store" });
      if (r.ok && r.status === 200) {
        try {
          await guardarAudioConProgreso(c, data.audio_url, r, (porcentaje) => {
            setQueue(prev => prev.map(t => t.id === track.id && t.status === "downloading" ? { ...t, progreso: porcentaje } : t));
          });
          guardadoOffline = true;
        } catch {
          // Algunos navegadores no permiten guardar streams: volver al
          // método anterior, sin porcentaje, sin perder la descarga offline.
          setQueue(prev => prev.map(t => t.id === track.id ? { ...t, progreso: null } : t));
          const respaldo = await fetch(data.audio_url, { headers: { Accept: "audio/*,*/*" }, cache: "no-store" });
          if (respaldo.ok && respaldo.status === 200) {
            await c.put(data.audio_url, respaldo.clone());
            guardadoOffline = true;
          }
        }
      }
    } catch {}
  }

  // Registrar una sola vez la canción offline para aplicar el límite entre dispositivos.
  if (guardadoOffline) {
    try {
      const aliases = [
        String(track.key || ""),
        sq,
        track.video_id || "",
        data.video_id || "",
        `${track.artist || ""} ${track.name || ""}`.trim(),
        `${(track.artist || "").toLowerCase()}|${(track.name || "").toLowerCase()}`,
      ].filter(Boolean);
      const r = await fetch("/api/pagos/offline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ track_key: String(track.key || sq).slice(0, 300), aliases }),
      });
      if (!r.ok) { guardadoOffline = false; }
    } catch { /* El archivo local sigue disponible; se sincroniza en otro intento. */ }
  }

  /* Si el usuario BORRÓ la canción mientras esta reparación corría,
     no la revivimos: marcamos el item como terminado y listo. */
  if (track.repair) {
    try {
      const actual = JSON.parse(localStorage.getItem("ml_mp3") || "{}");
      if (!actual[String(track.key)] && !(sq && actual[sq])) {
        setQueue(prev => prev.map(t => t.id === track.id ? { ...t, status: "done", savedAt: Date.now() } : t));
        return;
      }
    } catch {}
  }

  let metadataGuardada = false;
  try {
    const saved = JSON.parse(localStorage.getItem("ml_mp3") || "{}");
    /* No pisamos datos buenos que ya existieran (carátula, nombre real,
       o un audio_url previo) con datos peores de este intento. */
    const previo = saved[sq] || (track.key ? saved[String(track.key)] : null) || {};
    const tieneAudio = guardadoOffline || (!track.online_only && Boolean(previo.audio_url));
    const entry = {
      video_id: data.video_id || previo.video_id || "",
      audio_video_id: guardadoOffline ? (data.audio_video_id || "") : (previo.audio_video_id || ""),
      audio_url: guardadoOffline ? data.audio_url : (track.online_only ? "" : (previo.audio_url || "")),
      apple_url: data.apple_url || previo.apple_url || "",
      method: tieneAudio ? "audio" : "youtube",
      online_only: Boolean(track.online_only),
      title: data.title || data.video_title || previo.title || track.name,
      /* Datos REALES de la canción (iTunes): en reparaciones preferimos
         lo que ya estaba guardado; en descargas nuevas, lo que viene
         del track. Nunca el título del video de YouTube. */
      name: (track.repair ? (previo.name || track.name) : (track.name || previo.name)) || "",
      artist: (track.repair ? (previo.artist || track.artist) : (track.artist || previo.artist)) || "",
      cover: (track.repair ? (previo.cover || track.cover) : (track.cover || previo.cover)) || "",
      duration_ms: track.duration_ms || previo.duration_ms || null,
      album_id: track.album_id || previo.album_id || "",
      album_name: track.album_name || previo.album_name || "",
      source: track.source || previo.source || "",
      ytmusic: Boolean(track.ytmusic || previo.ytmusic || track.source === "ytmusic" || previo.source === "ytmusic"),
      /* ¿Vive solo dentro de una playlist? Reglas:
         - Si la canción YA era una descarga normal (visible en Mi música),
           se queda visible: no la escondemos.
         - Reparaciones respetan lo que ya estaba. */
      solo_playlist: track.repair
        ? Boolean(previo.solo_playlist)
        : (Boolean(track.solo_playlist) && !(previo.saved_at && !previo.solo_playlist)),
      saved_at: Date.now(),
    };
    saved[sq] = entry;
    if (track.key) saved[String(track.key)] = entry;
    localStorage.setItem("ml_mp3", JSON.stringify(saved));
    metadataGuardada = true;
  } catch {}

  /* Una reparación solo "termina" si consiguió el archivo; si no, queda
     como fallida y se vuelve a intentar en la próxima apertura o ciclo.
     Si SÍ conseguimos el archivo, también damos por terminados los
     items duplicados de la misma canción (adiós "esperando…" eternos). */
  const exito = descargaTerminada({
    guardadoOffline,
    metadataGuardada,
    onlineOnly: track.online_only,
    videoId: data.video_id,
    pendiente: data.pendiente,
  });
  if (!exito) {
    /* Contamos los intentos fallidos: tras 5, la auto-reparación deja
       de insistir con esa canción (hay canciones que simplemente no
       están en ningún lado). El botón ⟳ manual la reactiva. */
    try {
      const s = JSON.parse(localStorage.getItem("ml_mp3") || "{}");
      for (const k of [String(track.key), sq]) {
        if (k && s[k]) s[k] = { ...s[k], intentos_repair: (s[k].intentos_repair || 0) + 1 };
      }
      localStorage.setItem("ml_mp3", JSON.stringify(s));
    } catch {}
  }
  const nombreDe = (t) => ((t.name || "") + "|" + (t.artist || "")).toLowerCase();
  const esMismaCancion = (t) => t.id !== track.id && t.status !== "done" &&
    (String(t.key) === String(track.key) || (nombreDe(t) !== "|" && nombreDe(t) === nombreDe(track)));
  setQueue(prev => prev.map(t => {
    if (t.id === track.id) {
      return { ...t, status: exito ? "done" : "failed",
        error: exito ? undefined : motivoDescarga({ metadataGuardada, pendiente: data.pendiente, limite: !track.online_only && !puedeGuardarOffline && Boolean(data.audio_url), audioUrl: data.audio_url, httpStatus }),
        savedAt: Date.now(), bytes: data.bytes || 0 };
    }
    if (guardadoOffline && exito && esMismaCancion(t)) {
      return { ...t, status: "done", savedAt: Date.now() };
    }
    return t;
  }));

  if (track.repair) {
    if (guardadoOffline && exito) {
      notifyBrowser("Ahora disponible sin internet", `${track.name} — ${track.artist}`, track.cover);
    }
    return;   // sin notificación de "álbum listo" para reparaciones
  }

  if (!exito) return;
  notifyBrowser(
    guardadoOffline ? "Guardada sin internet" : "Disponible en línea",
    `${track.name} — ${track.artist}`,
    track.cover
  );

  // No afirmar que todo está guardado si queda alguna tarea pendiente,
  // fallida o marcada como solo online.
  const otras = currentQueue.filter(t => t.id !== track.id);
  if (guardadoOffline && otras.length && otras.every(t => t.status === "done" && !t.online_only)) {
    notifyBrowser("Descargas listas", "Las canciones de la cola están guardadas sin internet", track.cover);
  }
}

export function useDownloads() {
  return useContext(DownloadContext);
}
