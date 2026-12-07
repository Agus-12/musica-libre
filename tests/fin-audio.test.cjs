const { test } = require('node:test');
const assert = require('node:assert/strict');
const { crearControlFinAudio } = require('../app/utils/fin-audio.cjs');

test('ended y la recuperación solo avanzan una vez por reproducción', () => {
  const c = crearControlFinAudio();
  assert.equal(c.finalizar(), false);
  c.iniciar();
  assert.equal(c.finalizar(), true);
  assert.equal(c.finalizar(), false);
  c.iniciar();
  assert.equal(c.finalizar(), true);
});

test('una pausa explícita no se recupera ni avanza automáticamente', () => {
  const c = crearControlFinAudio();
  c.iniciar(); c.pausar();
  assert.equal(c.puedeReanudar(), false);
  assert.equal(c.finalizar(), false);
  c.reanudar();
  assert.equal(c.puedeReanudar(), true);
  assert.equal(c.finalizar(), true);
});

test('detener cancela la recuperación; volver a reproducir inicia otro ciclo', () => {
  const c = crearControlFinAudio();
  c.iniciar(); c.cancelar();
  assert.equal(c.finalizar(), false);
  assert.equal(c.puedeReanudar(), false);
  c.iniciar();
  assert.equal(c.finalizar(), true);
  c.reanudar();
  assert.equal(c.finalizar(), true);
});
