const { test } = require('node:test');
const assert = require('node:assert/strict');
const { separarDuplicados } = require('../app/utils/duplicadosPlaylist.cjs');
const pista = (name, artist, item_id, source='itunes') => ({item_type:'track',name,artist,item_id,source});
test('canción del álbum y canción individual no se agregan dos veces', () => {
  const antigua = pista('Corazón', 'Cantante', 'album-0');
  let r = separarDuplicados([antigua], [pista('Corazón','Cantante','album-0')]);
  assert.equal(r.duplicados.length, 1); assert.equal(r.aceptados.length, 0);
  r = separarDuplicados([antigua], [pista('CORAZON', 'cantante', 'id-distinto', 'deezer')]);
  assert.equal(r.duplicados.length, 1);
});
test('un álbum parcialmente agregado solo añade las canciones faltantes', () => {
  const album = [pista('Una','Cantante','1'),pista('Dos','Cantante','2'),pista('Una','Cantante','1')];
  const r = separarDuplicados([pista('Una','Cantante','otra','deezer')], album);
  assert.deepEqual(r.aceptados.map(t=>t.name), ['Dos']);
  assert.equal(r.duplicados.length, 2);
});
test('misma canción id con otra fuente no se confunde por id', () => {
  const r=separarDuplicados([pista('Otra','Alguien','123','itunes')], [pista('Tema','Artista','123','deezer')]);
  assert.equal(r.aceptados.length, 1);
});
test('conserva versiones distintas y evita comparar por título sin artista', () => {
  const r=separarDuplicados([pista('Tema','Artista','1')], [pista('Tema (Live)','Artista','2'),pista('Tema','Otro','3'),pista('Tema','','4')]);
  assert.equal(r.aceptados.length, 3);
});
test('un álbum antiguo no bloquea canciones con nombre parecido', () => {
  const r=separarDuplicados([{item_type:'album',item_id:'42',source:'itunes',name:'Una',artist:'Artista'}], [pista('Una','Artista','1')]);
  assert.equal(r.aceptados.length, 1);
});
