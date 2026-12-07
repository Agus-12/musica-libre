"use client";
import { useState } from "react";
import { useUser } from "./UserContext";
import { pistasParaPlaylist } from "../utils/albumPlaylist.cjs";

function Ico({ d, size = 16 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
}

export default function AddToPlaylistModal({ item, onClose }) {
  const { playlists, createPlaylist, loadPlaylists } = useUser();
  const [showNew, setShowNew] = useState(playlists.length === 0);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [loading, setLoading] = useState(false);
  const [added, setAdded] = useState("");
  const [error, setError] = useState("");

  async function prepararAlbum() {
    if (item.item_type !== "album") return null;
    const source = item.source === "deezer" ? "deezer" : "itunes";
    const action = source === "deezer" ? "album" : "lookup";
    const url = `/api/music?action=${action}&id=${encodeURIComponent(item.item_id)}&source=${source}&v=4`;
    const res = await fetch(url);
    const album = await res.json();
    if (!res.ok || album.error) throw new Error(album.error || "No se pudo consultar el álbum");
    return pistasParaPlaylist(album, item);
  }

  async function agregar(playlistId, pistas) {
    const items = pistas || [{ ...item, extra_data: item.extra_data || {} }];
    const res = await fetch("/api/playlists", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add-items", playlist_id: playlistId, items, ordenar_items: Boolean(pistas) }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "No se pudieron agregar las canciones.");
    if (Number(data.agregados) + Number(data.duplicados || 0) !== items.length)
      throw new Error("No se pudieron procesar todas las canciones.");
    return { cantidad: data.agregados, duplicados: data.duplicados || 0 };
  }

  async function handleAdd(playlistId, playlistName) {
    if (loading) return;
    setLoading(true); setError("");
    try {
      const pistas = await prepararAlbum();
      const resultado = await agregar(playlistId, pistas);
      setAdded({ name: playlistName, ...resultado, album: Boolean(pistas) });
      await loadPlaylists();
    } catch (e) { setError(e.message || "Error de conexión. Inténtalo de nuevo."); }
    finally { setLoading(false); }
  }

  async function handleCreate() {
    if (!newName.trim() || loading) return;
    setLoading(true); setError("");
    let pl = null;
    try {
      // Primero consultar el álbum: no crear una playlist vacía si falla la búsqueda.
      const pistas = await prepararAlbum();
      pl = await createPlaylist(newName.trim(), newDesc.trim());
      if (!pl || String(pl.id).startsWith("temp-")) {
        await loadPlaylists();
        throw new Error("No se pudo crear la playlist. Revisa tu conexión.");
      }
      const resultado = await agregar(pl.id, pistas);
      setAdded({ name: pl.name, ...resultado, album: Boolean(pistas) });
      await loadPlaylists();
    } catch (e) {
      if (pl && !String(pl.id).startsWith("temp-")) {
        await loadPlaylists();
        setShowNew(false);
        setError("La playlist se creó, pero no se agregaron las canciones. Selecciónala para reintentar.");
      } else setError(e.message || "Error de conexión. Inténtalo de nuevo.");
    } finally { setLoading(false); }
  }

  const IS = { padding: "10px 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--panel)", color: "var(--text-strong)", fontSize: "0.95em", outline: "none", width: "100%", boxSizing: "border-box" };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 20 }} onClick={() => { if (!loading) onClose(); }}>
      <div style={{ background: "#0f0f1a", borderRadius: 16, padding: 25, maxWidth: 400, width: "100%", border: "1px solid var(--border)", position: "relative" }} onClick={e => e.stopPropagation()}>
        <h3 style={{ fontSize: "1.2em", marginBottom: 5 }}>Agregar a playlist</h3>
        <p style={{ color: "var(--text3)", fontSize: "0.85em", marginBottom: 15 }}>
          {item.name} — {item.artist}{item.item_type === "album" && <span> · Se agregarán sus canciones</span>}
        </p>

        {added ? (
          <div style={{ textAlign: "center", padding: 20 }}>
            <div style={{ fontSize: "2em", marginBottom: 10, color: added.cantidad ? "#22c55e" : "var(--text3)", fontWeight: 800 }}>{added.cantidad ? "✓" : "i"}</div>
            <p style={{ color: added.cantidad ? "#22c55e" : "var(--text3)" }}>{added.cantidad ? (added.album ? `${added.cantidad} canciones agregadas a "${added.name}"` : `Canción agregada a "${added.name}"`) : (added.album ? `Estas canciones ya están en "${added.name}"` : `Esta canción ya está en "${added.name}"`)}</p>
            {added.cantidad > 0 && added.duplicados > 0 && <p style={{ color: "var(--text3)", fontSize: "0.85em", marginTop: 6 }}>{added.duplicados} {added.duplicados === 1 ? "canción ya estaba" : "canciones ya estaban"} en la playlist y no se {added.duplicados === 1 ? "repitió" : "repitieron"}.</p>}
            <button onClick={onClose} style={{ marginTop: 10, padding: "8px 16px", borderRadius: 8, border: "none", background: "var(--accent)", color: "#fff", cursor: "pointer" }}>OK</button>
          </div>
        ) : (
          <>
            {/* Create new playlist */}
            <button onClick={() => setShowNew(!showNew)} style={{ width: "100%", padding: "10px", borderRadius: 8, border: "1px dashed var(--accent)", background: "transparent", color: "var(--accent)", cursor: "pointer", marginBottom: 12, fontSize: "0.9em" }}>
              + Crear nueva playlist
            </button>

            {showNew && (
              <div style={{ background: "var(--panel)", borderRadius: 10, padding: 15, marginBottom: 12, border: "1px solid var(--border)" }}>
                <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="Nombre de la playlist" style={{ ...IS, marginBottom: 8 }} />
                <input value={newDesc} onChange={e => setNewDesc(e.target.value)} placeholder="Descripción (opcional)" style={IS} />
                <button onClick={handleCreate} disabled={loading || !newName.trim()} style={{ marginTop: 8, width: "100%", padding: "8px", borderRadius: 8, border: "none", background: "#22c55e", color: "#fff", cursor: "pointer", fontWeight: 600 }}>
                  {loading ? "Agregando..." : "Crear y agregar"}
                </button>
              </div>
            )}

            {loading && <p role="status" style={{ color: "var(--text3)", fontSize: "0.8em", marginBottom: 8 }}>Agregando, espera un momento...</p>}

            {/* Existing playlists */}
            {playlists.length > 0 && (
              <div>
                <div style={{ color: "var(--text3)", fontSize: "0.8em", marginBottom: 8 }}>Tus playlists:</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 200, overflowY: "auto" }}>
                  {playlists.map(pl => (
                    <button key={pl.id} onClick={() => handleAdd(pl.id, pl.name)} disabled={loading} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--panel)", color: "var(--text2)", cursor: "pointer", textAlign: "left" }}>
                      {pl.cover_url ? (
                        <img src={pl.cover_url} style={{ width: 36, height: 36, borderRadius: 6, objectFit: "cover" }} />
                      ) : (
                        <div style={{ width: 36, height: 36, borderRadius: 6, background: "var(--border)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.1em" }}><Ico d={<><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></>} size={18} /></div>
                      )}
                      <div>
                        <div style={{ fontWeight: 600, fontSize: "0.9em" }}>{pl.name}</div>
                        <div style={{ color: "var(--text5)", fontSize: "0.75em" }}>{pl.description || "Sin descripción"}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {error && <div style={{ color: "#ef4444", fontSize: "0.85em", marginTop: 8 }}>{error}</div>}
          </>
        )}

        <button onClick={onClose} disabled={loading} aria-label="Cerrar" style={{ position: "absolute", top: 12, right: 15, background: "none", border: "none", color: "var(--text5)", fontSize: "1.3em", cursor: "pointer" }}>✕</button>
      </div>
    </div>
  );
}
