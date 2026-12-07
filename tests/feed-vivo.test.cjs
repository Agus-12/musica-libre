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

test('portada de respaldo pertenece a la pista exacta y solo permite CDN seguros', () => {
  const { urlOembedPista, portadaOembed } = require('../app/utils/top-mexico.cjs');
  const id='0vGKL7wzfkhzGEJScbYt7N';
  assert.equal(urlOembedPista('spotify:track:'+id), 'https://open.spotify.com/oembed?url='+encodeURIComponent('https://open.spotify.com/track/'+id));
  assert.equal(urlOembedPista('spotify:album:'+id), '');
  assert.equal(urlOembedPista('spotify:track:../../evil'), '');
  assert.match(portadaOembed('https://image-cdn-fa.spotifycdn.com/image/abc'), /^https:/);
  assert.match(portadaOembed('https://i.scdn.co/image/abc'), /^https:/);
  assert.equal(portadaOembed('https://spotifycdn.com.evil.test/image'), '');
  assert.equal(portadaOembed('http://i.scdn.co/image/abc'), '');
});
test('el Top muestra solo fecha día y mes, sin nombre de servicio ni hora; conserva copia guardada', () => {
  const { subtituloTop } = require('../app/utils/top-mexico.cjs');
  const s=subtituloTop('2026-08-17T12:00:00',false);
  assert.match(s, /^Top 50 · 17 ago\.?$/);
  assert.doesNotMatch(s, /spotify|consultado|2026|\d\d:\d\d/i);
  assert.match(subtituloTop('2026-08-17T12:00:00',true), /^Copia guardada · Top 50 · /);
  assert.equal(subtituloTop(null,false),'Top 50');
});
test('ver más conserva la portada previa aunque no exista un álbum identificado', () => {
  const { conservarPortadaTop } = require('../app/utils/top-mexico.cjs');
  assert.deepEqual(conservarPortadaTop({id:'1',cover:'',album_id:'',source:''},{id:'1',cover:'url',album_id:'',source:''}),{id:'1',cover:'url',album_id:'',source:''});
  assert.deepEqual(conservarPortadaTop({id:'1',cover:'',album_id:'',source:''},{id:'1',cover:'url',album_id:'42',source:'deezer'}),{id:'1',cover:'url',album_id:'42',source:'deezer'});
});
