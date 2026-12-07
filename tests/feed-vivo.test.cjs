const { test } = require('node:test');
const assert = require('node:assert/strict');
const { semillasParaTi } = require('../app/utils/para-ti.cjs');
const { parseSpotifyEmbed, coincidencia } = require('../app/utils/top-mexico.cjs');
test('descargas duplicadas por clave no aumentan el peso y rota las semillas', () => {
  const favs = [{item_type:'artist', name:'B'}, {item_type:'artist',name:'C'}, {item_type:'artist',name:'D'}];
  const song = {name:'Tema', artist:'A', audio_url:'audio'};
  const a = semillasParaTi(favs, {one:song,two:song}, {}, 0, 1);
  assert.deepEqual(a, ['B','C','D']);
  assert.deepEqual(semillasParaTi(favs, {one:song,two:song}, {}, 1, 1), ['C','D','A']);
});
test('escuchas recientes solo cuentan una vez por canción', () => {
  const s={name:'Tema',artist:'A',last:1000,n:1};
  assert.equal(semillasParaTi([{item_type:'artist',name:'B'}], {}, {x:s,y:s}, 0, 1000)[0], 'A');
});
test('playlist mantiene posiciones y el matching no inventa álbumes', () => {
  const data = {props:{trackList:[{uri:'spotify:track:1',title:'Canción',subtitle:'Ártista, Otro'}]}};
  const html = '<script id="__NEXT_DATA__" type="application/json">'+JSON.stringify(data)+'</script>';
  const [t] = parseSpotifyEmbed(html); assert.equal(t.rank,1);
  assert.equal(coincidencia(t,[{title:'Canción',artist:{name:'Otro'},album:{id:2}}]),null);
  assert.equal(coincidencia(t,[{title:'Canción',artist:{name:'Artista'},album:{id:3}}]).album.id,3);
  assert.equal(coincidencia(t,[{title:'Canción (Live)',artist:{name:'Artista'},album:{id:3}}]),null);
});
test('Top México y global se mantienen distintos y ver más incluye 50 sin alterar el orden', () => {
  const { PLAYLISTS } = require('../app/utils/top-mexico.cjs');
  assert.notEqual(PLAYLISTS.mexico, PLAYLISTS.global);
  const entries = Array.from({length:50},(_,i)=>({uri:'spotify:track:'+i,title:'Tema '+i,subtitle:'Artista'}));
  const html='<script id="__NEXT_DATA__" type="application/json">'+JSON.stringify({trackList:entries})+'</script>';
  assert.equal(parseSpotifyEmbed(html).length,14);
  const tracks=parseSpotifyEmbed(html,50);
  assert.equal(tracks.length,50); assert.equal(tracks[13].rank,14); assert.equal(tracks[49].rank,50);
});
