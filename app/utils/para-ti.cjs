function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' '); }
function semillasParaTi(favorites, mp3s, stats, rotacion = 0, ahora = Date.now()) {
  const artistas = new Map(), canciones = new Map();
  function sumar(artist, peso) {
    const key = norm(artist); if (!key) return;
    const old = artistas.get(key) || { name: artist.trim(), score: 0 };
    old.score += peso; artistas.set(key, old);
  }
  for (const f of favorites || []) {
    if (f.item_type === 'artist') sumar(f.name, 5);
    else if (f.artist) sumar(f.artist, f.item_type === 'album' ? 3 : 2);
  }
  for (const d of Object.values(mp3s || {})) {
    if (!d || !d.audio_url || !d.artist || !d.name || d.solo_playlist) continue;
    const key = norm(d.artist) + '|' + norm(d.name);
    if (!canciones.has(key)) canciones.set(key, d);
  }
  for (const d of canciones.values()) sumar(d.artist, 2);
  const statsUnicas = new Map();
  for (const s of Object.values(stats || {})) {
    if (!s || !s.artist || !s.name || !s.last) continue;
    const key = norm(s.artist) + '|' + norm(s.name);
    if (!statsUnicas.has(key) || s.last > statsUnicas.get(key).last) statsUnicas.set(key, s);
  }
  for (const s of statsUnicas.values()) {
    const dias = Math.max(0, (ahora - Number(s.last)) / 86400000);
    if (dias < 90) sumar(s.artist, (dias < 7 ? 5 : dias < 30 ? 3 : 1) + Math.min(Number(s.n) || 0, 5) * 0.2);
  }
  const ranked = [...artistas.values()].sort((a,b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, 15);
  if (ranked.length <= 3) return ranked.map(x => x.name);
  const start = ((rotacion % ranked.length) + ranked.length) % ranked.length;
  return Array.from({length: 3}, (_, i) => ranked[(start + i) % ranked.length].name);
}
module.exports = { semillasParaTi };
