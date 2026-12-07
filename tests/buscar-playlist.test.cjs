const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buscarEnPlaylist } = require('../app/utils/buscarPlaylist.cjs');
const items = [{name:'Corazón',artist:'Artista'}, {name:'Otra',artist:'José'}, {name:'Tercera',artist:'Alguien'}];
test('busca por canción o artista sin distinguir mayúsculas ni acentos', () => {
  assert.deepEqual(buscarEnPlaylist(items, ' CORAZON '), [items[0]]);
  assert.deepEqual(buscarEnPlaylist(items, 'jose'), [items[1]]);
});
test('no altera la lista ni devuelve elementos sin coincidencias', () => {
  assert.equal(buscarEnPlaylist(items, '  '), items);
  assert.deepEqual(buscarEnPlaylist(items, 'ninguna'), []);
  assert.equal(items.length, 3);
});
