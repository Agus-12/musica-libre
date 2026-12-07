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
// Solo se consulta la portada de la pista exacta, nunca se adivina un álbum.
function urlOembedPista(uri) {
  const match = String(uri || '').match(/^spotify:track:([a-zA-Z0-9]{22})$/);
  return match ? 'https://open.spotify.com/oembed?url=' + encodeURIComponent('https://open.spotify.com/track/' + match[1]) : '';
}
function portadaOembed(valor) {
  try {
    const u = new URL(String(valor || ''));
    const h = u.hostname.toLowerCase();
    if (u.protocol !== 'https:' || !(h === 'scdn.co' || h.endsWith('.scdn.co') || h === 'spotifycdn.com' || h.endsWith('.spotifycdn.com'))) return '';
    return u.href;
  } catch { return ''; }
}
function subtituloTop(consultado, guardado) {
  const fecha = consultado ? new Date(consultado) : new Date(NaN);
  const dia = Number.isNaN(fecha.getTime()) ? '' : fecha.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
  return [guardado ? 'Copia guardada' : '', 'Top 50', dia].filter(Boolean).join(' · ');
}
function conservarPortadaTop(actual, anterior) {
  if (!anterior) return actual;
  return {
    ...actual,
    cover: actual.cover || anterior.cover || '',
    album_id: actual.album_id || anterior.album_id || '',
    source: actual.album_id ? actual.source : (anterior.album_id ? anterior.source : actual.source),
  };
}
module.exports = { PLAYLIST, PLAYLISTS, parseSpotifyEmbed, coincidencia, urlOembedPista, portadaOembed, subtituloTop, conservarPortadaTop };
