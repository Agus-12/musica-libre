// AURA - Service Worker
// La huella de build cambia en cada deploy: asi el navegador detecta
// "hay version nueva" y muestra el aviso de novedades.
const AURA_BUILD = "2026-08-25-inicio2";
// Handles offline caching for PWA

const CACHE_NAME = 'ml-static-v11';
const STATIC_CACHE = 'ml-static-v11';
const DATA_CACHE = 'ml-data-v4';
const IMAGE_CACHE = 'ml-images-v5';
const SAVED_CACHE = 'ml-saved-v1';

// Static assets to cache immediately
const STATIC_ASSETS = [
  '/',
  '/spotify',
  '/profile',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
];

// Install: cache static assets pero NO saltamos waiting —
// esperamos a que el usuario toque "Actualizar" en el banner de la app
// para que pueda decidir cuándo aplicar la nueva versión.
/* Refresca las páginas base UNA a UNA y sin morir si alguna falla.
   Antes: addAll fallaba completo con una sola página caída, y peor,
   tras actualizar podía quedar cacheada una página VIEJA (ej: /profile
   con el menú anterior) que el modo sin datos servía eternamente. */
async function cachearPaginasFrescas() {
  try {
    const cache = await caches.open(STATIC_CACHE);
    await Promise.allSettled(STATIC_ASSETS.map(async (u) => {
      try {
        const r = await fetch(u, { cache: 'no-store' });
        if (r && r.ok) await cache.put(u, r);
      } catch {}
    }));
  } catch {}
}

self.addEventListener('install', (event) => {
  event.waitUntil(cachearPaginasFrescas());
});

// Activate: clean old caches y tomar control de los clientes cuando
// recibamos SKIP_WAITING (es decir, cuando el usuario ya tocó Actualizar).
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== STATIC_CACHE && key !== DATA_CACHE && key !== IMAGE_CACHE && key !== SAVED_CACHE)
            .map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
      .then(() => cachearPaginasFrescas())
  );
});

// Fetch strategy
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== 'GET') return;

  // Skip chrome-extension and other non-http
  if (!url.protocol.startsWith('http')) return;

  /* Ping de red (~500 bytes): único request que puede salir aunque el
     modo sin datos esté activo. Sirve para avisarle al usuario
     "hay internet disponible, ¿querés desactivar el modo?" */
  if (url.searchParams.has('aura-ping')) {
    event.respondWith(fetch(request, { cache: 'no-store' }).catch(() => new Response('', { status: 503 })));
    return;
  }

  // Portadas servidas por nuestro proxy: cache primero, así se ven sin
  // internet (incluida la carátula de la pantalla de bloqueo).
  if (url.pathname.startsWith('/api/proxy')) {
    event.respondWith(cacheFirstWithNetwork(event, IMAGE_CACHE));
    return;
  }

  /* Transferencia para descarga offline: dejar pasar el stream sin
     precargarlo aquí para que la app pueda medir bytes reales. La URL
     final del audio sigue usando audioConRange como siempre. */
  if (url.searchParams.has('aura-transferencia') && url.pathname.startsWith('/audio/')) {
    event.respondWith((async () => {
      if (await modoSinDatos()) return new Response('Modo sin datos activo', { status: 503 });
      return fetch(request, { cache: 'no-store' });
    })());
    return;
  }

  /* ── AUDIO: manejo de Range (esto es lo que arregla el iPhone) ──
     Safari/iOS pide "Range: bytes=0-1" y EXIGE un 206 Partial Content.
     Si le devolvemos el archivo entero con 200, no reproduce: barra de
     progreso muerta y duración 0:00. Es un bug viejo de WebKit.
     Chrome/Android lo toleran, iPhone no.

     Además el Cache API se niega a guardar respuestas 206, así que
     guardamos SIEMPRE la respuesta completa (200) y recortamos nosotros
     el pedacito que pidieron. */
  if (request.destination === 'audio' || /\.(m4a|mp3|webm|opus|aac)$/i.test(url.pathname)) {
    event.respondWith(audioConRange(event));
    return;
  }

  /* El panel administrativo contiene datos privados y puede tardar más de
     cinco segundos. Nunca guardarlo en caché ni cortar su respuesta con el
     timeout genérico; el cliente maneja su propio límite de espera. */
  if (url.pathname.startsWith('/api/admin/')) {
    event.respondWith((async () => {
      if (await modoSinDatos()) return new Response(JSON.stringify({ error: 'Modo sin datos activo', offline: true }), { status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
      try { return await fetch(request, { cache: 'no-store' }); }
      catch { return new Response(JSON.stringify({ error: 'Sin conexión', offline: true }), { status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }); }
    })());
    return;
  }

  // API requests
  if (url.pathname.startsWith('/api/')) {
    /* Top México maneja su propia copia con fecha en la pantalla. La red
       debe ser real para distinguir una copia guardada de una consulta nueva. */
    if (url.pathname === '/api/top-mexico') {
      event.respondWith((async () => {
        if (await modoSinDatos()) return new Response(JSON.stringify({ error: 'Modo sin datos', offline: true }), { headers: { 'Content-Type': 'application/json' }, status: 503 });
        return fetch(request).catch(() => new Response(JSON.stringify({ error: 'Sin conexión', offline: true }), { headers: { 'Content-Type': 'application/json' }, status: 503 }));
      })());
      return;
    }
    /* download-mp3 NUNCA se cachea: es el polling de descargas y una
       respuesta vieja ("pendiente") rompería el estado real. */
    if (url.pathname.startsWith('/api/download-mp3')) {
      event.respondWith((async () => {
        if (await modoSinDatos()) {
          return new Response(JSON.stringify({ error: 'Modo sin datos activo', offline: true }), { headers: { 'Content-Type': 'application/json' }, status: 503 });
        }
        return fetch(request).catch(() => new Response(
          JSON.stringify({ error: 'Sin conexión', offline: true }),
          { headers: { 'Content-Type': 'application/json' }, status: 503 }
        ));
      })());
      return;
    }
    /* Feed y búsquedas: caché primero + refresco por detrás. La pantalla
       aparece AL INSTANTE con lo último que viste y se actualiza sola.
       Antes era red-primero: cada entrada al inicio esperaba a iTunes. */
    if (url.pathname.startsWith('/api/music') || url.pathname.startsWith('/api/browse')) {
      event.respondWith(staleWhileRevalidate(event, DATA_CACHE));
      return;
    }
    // Resto de APIs: network first, fallback to cache
    event.respondWith(networkFirstWithCache(event, DATA_CACHE));
    return;
  }

  // Images and audio from external sources: cache first (serve offline)
  if (request.destination === 'image' || url.pathname.startsWith('/api/proxy')) {
    event.respondWith(cacheFirstWithNetwork(event, IMAGE_CACHE));
    return;
  }

  /* NAVEGACIÓN (el HTML de la página): SIEMPRE red primero.
     Antes usábamos staleWhileRevalidate, que servía la copia vieja y
     recién después buscaba la nueva: por eso las actualizaciones podían
     tardar días en verse. Ahora, con internet siempre ves lo último;
     sin internet cae a la copia guardada. */
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith((async () => {
      try {
        if (await modoSinDatos()) throw new Error('modo-sin-datos');
        const fresca = await conTimeout(fetch(request), 4000);
        if (fresca && fresca.ok) {
          const cache = await caches.open(STATIC_CACHE);
          cache.put(request, fresca.clone());
          return fresca;
        }
        return fresca;
      } catch {
        const guardada = await caches.match(request);
        if (guardada) return guardada;
        const inicio = await caches.match('/spotify');
        if (inicio) return inicio;
        return new Response('Sin conexión', { status: 503 });
      }
    })());
    return;
  }

  // Check saved offline cache first for any URL we cached manually
  event.respondWith((async () => {
    try {
      const savedCache = await caches.open(SAVED_CACHE);
      const savedMatch = await savedCache.match(event.request);
      if (savedMatch) return savedMatch;
    } catch {}
    // Not in saved cache — continue with normal strategy
    if (STATIC_ASSETS.includes(url.pathname) || 
        url.pathname.match(/\.(js|css|woff2?|png|jpg|svg|ico)$/)) {
      return cacheFirstWithNetwork(event, STATIC_CACHE);
    }
    return staleWhileRevalidate(event, STATIC_CACHE);
  })());
  return;
});

// ── Strategies ──

/* Red con LÍMITE de tiempo: si la conexión está caída o inservible
   (wifi muerto, datos sin señal real), no nos quedamos colgados
   esperando: a los pocos segundos caemos al modo offline (caché). */
/* "Modo sin datos": interruptor manual del usuario (Personalizar).
   iOS no deja a las webs distinguir WiFi de datos móviles, así que
   cuando está activo NO tocamos la red para nada: todo del caché. */
async function modoSinDatos() {
  try {
    const c = await caches.open('ml-config');
    return Boolean(await c.match('modo-sin-datos'));
  } catch { return false; }
}

function conTimeout(promesa, ms) {
  return Promise.race([
    promesa,
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)),
  ]);
}

async function networkFirstWithCache(event, cacheName) {
  try {
    if (await modoSinDatos()) throw new Error('modo-sin-datos');
    const response = await conTimeout(fetch(event.request), 5000);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(event.request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    return new Response(JSON.stringify({ error: 'Sin conexión', offline: true }), {
      headers: { 'Content-Type': 'application/json' },
      status: 503,
    });
  }
}

async function cacheFirstWithNetwork(event, cacheName) {
  const cached = await caches.match(event.request);
  if (cached) return cached;
  try {
    if (await modoSinDatos()) return new Response('', { status: 404 });
    const response = await fetch(event.request);
    /* OJO: las carátulas de otros dominios (Deezer, Apple, YouTube) son
       respuestas "opacas" (status 0, ok=false) y el filtro de antes las
       rechazaba → sin internet desaparecían TODAS las portadas. Las
       opacas se pueden cachear perfectamente. */
    if (response.ok || response.type === 'opaque') {
      const cache = await caches.open(cacheName);
      cache.put(event.request, response.clone());
    }
    return response;
  } catch {
    return new Response('', { status: 404 });
  }
}

async function staleWhileRevalidate(event, cacheName) {
  const cached = await caches.match(event.request);
  if (await modoSinDatos()) {
    return cached || new Response(JSON.stringify({ error: 'Modo sin datos activo', offline: true }), {
      headers: { 'Content-Type': 'application/json' }, status: 503,
    });
  }
  const fetchPromise = fetch(event.request).then((response) => {
    if (response.ok) {
      const cache = caches.open(cacheName);
      cache.then(c => c.put(event.request, response.clone()));
    }
    return response;
  }).catch(() => cached);
  return cached || fetchPromise;
}

// Listen for messages from the app
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CACHE_URLS') {
    const urls = event.data.urls;
    caches.open(IMAGE_CACHE).then((cache) => {
      cache.addAll(urls.filter(u => u && u.startsWith('http')));
    });
  }
});


/* ── Audio con soporte de Range ────────────────────────────────
   Devuelve 206 cuando el navegador lo pide, sirviendo desde caché
   si ya lo tenemos (eso es lo que hace que suene sin internet). */
async function audioConRange(event) {
  const request = event.request;
  const rango = request.headers.get('range');
  const cache = await caches.open(SAVED_CACHE);

  // Buscamos la versión COMPLETA guardada (ignorando el header Range)
  let completa = await cache.match(request, { ignoreVary: true, ignoreSearch: false });

  if (!completa) {
    if (await modoSinDatos()) {
      return new Response('Modo sin datos activo', { status: 504, statusText: 'Sin datos' });
    }
    // No la tenemos: la pedimos entera (sin Range) para poder guardarla.
    try {
      const limpia = new Request(request.url, {
        method: 'GET',
        headers: new Headers({ Accept: 'audio/*,*/*' }),
        mode: request.mode === 'navigate' ? 'cors' : request.mode,
        credentials: request.credentials,
        // Directo a la red: el caché HTTP de Safari podía revivir una
        // copia vieja corrupta de esta misma URL (el ruido blanco).
        cache: 'no-store',
      });
      const resp = await fetch(limpia);
      if (resp && resp.status === 200) {
        try { await cache.put(request.url, resp.clone()); } catch {}
        completa = resp;
      } else if (resp) {
        // 206 u otra cosa: la pasamos tal cual, sin cachear.
        return resp;
      }
    } catch {
      // Sin internet y sin copia guardada: no hay nada que hacer.
      return new Response('Audio no disponible sin conexión', {
        status: 504, statusText: 'Sin conexión',
      });
    }
  }

  if (!completa) return new Response('No disponible', { status: 504 });
  if (!rango) return completa;

  // Recortamos el pedazo pedido y respondemos 206, como espera Safari.
  try {
    const buf = await completa.arrayBuffer();
    const total = buf.byteLength;
    const m = /bytes=(\d*)-(\d*)/.exec(rango);
    let inicio = m && m[1] ? parseInt(m[1], 10) : 0;
    let fin = m && m[2] ? parseInt(m[2], 10) : total - 1;
    if (isNaN(inicio) || inicio < 0) inicio = 0;
    if (isNaN(fin) || fin >= total) fin = total - 1;

    if (inicio > fin || inicio >= total) {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': 'bytes */' + total },
      });
    }

    return new Response(buf.slice(inicio, fin + 1), {
      status: 206,
      statusText: 'Partial Content',
      headers: {
        'Content-Type': completa.headers.get('Content-Type') || 'audio/mp4',
        'Content-Range': 'bytes ' + inicio + '-' + fin + '/' + total,
        'Content-Length': String(fin - inicio + 1),
        'Accept-Ranges': 'bytes',
      },
    });
  } catch {
    return completa;
  }
}


/* El aviso de "versión nueva" manda este mensaje al tocar Actualizar. */
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
