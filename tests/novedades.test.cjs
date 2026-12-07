const { test } = require('node:test');
const assert = require('node:assert/strict');
const novedades = require('../public/novedades.json');

test('una sola lista de novedades, clara y sin emojis', () => {
  assert.equal(novedades.titulo, 'Novedades de AURA');
  assert.equal(novedades.version, 'v21');
  assert.ok(Array.isArray(novedades.cambios));
  assert.ok(novedades.cambios.length > 0 && novedades.cambios.length <= 8);
  assert.ok(novedades.cambios.every(c => typeof c === 'string' && c.length > 0));
  assert.doesNotMatch(JSON.stringify(novedades), /\p{Extended_Pictographic}/u);
});
