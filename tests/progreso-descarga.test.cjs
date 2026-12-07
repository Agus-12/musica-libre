const { test } = require('node:test');
const assert = require('node:assert/strict');
const { guardarAudioConProgreso } = require('../app/utils/guardarAudioConProgreso.cjs');
function cacheFalsa() { return { async put(key, response) { this.key = key; this.bytes = Buffer.from(await response.arrayBuffer()); } }; }
test('guarda bytes completos con la clave original y porcentaje real', async () => {
  const contenido = Buffer.from('1234567890');
  const respuesta = new Response(contenido, { headers: { 'content-length': '10', 'content-type': 'audio/mp4' } });
  const cache = cacheFalsa(), avances = [];
  await guardarAudioConProgreso(cache, 'https://example.org/audio/a.m4a', respuesta, p => avances.push(p));
  assert.equal(cache.key, 'https://example.org/audio/a.m4a');
  assert.deepEqual(cache.bytes, contenido);
  assert.deepEqual(avances, [99]); // nunca 100 antes de terminar de guardar
});
test('sin tamaño conocido guarda sin inventar un porcentaje', async () => {
  const cache = cacheFalsa(), avances = [];
  await guardarAudioConProgreso(cache, 'url', new Response('audio'), p => avances.push(p));
  assert.equal(cache.bytes.toString(), 'audio');
  assert.deepEqual(avances, []);
});
test('no acepta audio incompleto', async () => {
  const cache = cacheFalsa();
  await assert.rejects(guardarAudioConProgreso(cache, 'url', new Response('corto', { headers: {'content-length': '20'} }), () => {}), /incompleta/);
  assert.equal(cache.bytes, undefined);
});
