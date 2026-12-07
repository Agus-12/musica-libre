const PLAYLISTS = { mexico: '37i9dQZEVXbO3qyFxbkOE1', global: '37i9dQZEVXbMDoHDwVN2tF' };
const PLAYLIST = PLAYLISTS.mexico;
function parseSpotifyEmbed(html, limite = 14) {
  const m = String(html).match(/<script id="__NEXT_DATA__" type="application\/json"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('No se pudo leer la lista de Spotify');
  const root = JSON.parse(m[1]);
  function buscar(o, depth = 0) {
    if (!o || typeof o !== 'object' || depth > 8) return null;
    if (Array.isArray(o.trackList) && o.trackList.length) return o;
    for (const v of Object.values(o)) { const found = buscar(v, depth + 1); if (found) return found; }
    return null;
  }
  const list = buscar(root);
  if (!list) throw new Error('Spotify no devolvió canciones');
  return list.trackList.slice(0, Math.max(0, Math.min(Number(limite) || 14, 50))).map((t, i) => ({
    id: String(t.uri || i), name: String(t.title || t.name || ''), artist: String(t.subtitle || ''), rank: i + 1,
  })).filter(t => t.name && t.artist);
}
function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' '); }
function coincidencia(track, candidates) {
  const artist = norm(track.artist.split(',')[0]);
  const title = norm(track.name);
  return (candidates || []).find(t => title && artist && norm(t.title) === title && norm(t.artist?.name) === artist && t.album?.id) || null;
}
module.exports = { PLAYLIST, PLAYLISTS, parseSpotifyEmbed, coincidencia };
