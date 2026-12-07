const { test } = require('node:test');
const assert = require('node:assert/strict');
const { pistasParaPlaylist } = require('../app/utils/albumPlaylist.cjs');
const item = { item_id: '42', artist: 'Artista', source: 'itunes', cover_url: 'portada' };
test('convierte el álbum en pistas ordenadas y reproducibles', () => {
  const tracks = pistasParaPlaylist({ id: '42', source: 'itunes', total_tracks: 2, tracks: [
    { name: 'Primera', preview_url: 'https://example.com/preview', duration_ms: 123 },
    { name: 'Segunda', artist: 'Invitado' },
  ] }, item);
  assert.deepEqual(tracks.map(t => t.item_id), ['42-0', '42-1']);
  assert.equal(tracks[0].item_type, 'track');
  assert.equal(tracks[0].extra_data.preview_url, 'https://example.com/preview');
  assert.equal(tracks[0].extra_data.duration_ms, 123);
  assert.equal(tracks[1].artist, 'Invitado');
});
test('usa la fuente y el id del álbum rescatado', () => {
  const [track] = pistasParaPlaylist({ id: '999', source: 'deezer', tracks: [{ name: 'Canción' }] }, item);
  assert.equal(track.source, 'deezer');
  assert.equal(track.item_id, '999-0');
  assert.equal(track.extra_data.album_id, '999');
});
test('no guarda álbumes vacíos, incompletos o sin nombre', () => {
  assert.throws(() => pistasParaPlaylist({ tracks: [] }, item), /No se pudieron/);
  assert.throws(() => pistasParaPlaylist({ total_tracks: 2, tracks: [{ name: 'Una' }] }, item), /1 de 2/);
  assert.throws(() => pistasParaPlaylist({ tracks: [{ name: '' }] }, item), /Faltan datos/);
  assert.throws(() => pistasParaPlaylist({ tracks: Array.from({ length: 301 }, () => ({ name: 'Una' })) }, item), /más de 300/);
});
