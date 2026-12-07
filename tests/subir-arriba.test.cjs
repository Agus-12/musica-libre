const { test } = require('node:test');
const assert = require('node:assert/strict');
const { subirAlInicio } = require('../app/utils/subir-arriba.cjs');

test('la flecha sube al principio suavemente', () => {
  const llamadas = [];
  subirAlInicio({ matchMedia: () => ({ matches: false }), scrollTo: (...a) => llamadas.push(a) });
  assert.deepEqual(llamadas, [[{ top: 0, behavior: 'smooth' }]]);
});
test('respeta movimiento reducido y conserva alternativa si falla scroll suave', () => {
  const llamadas = [];
  subirAlInicio({ matchMedia: () => ({ matches: true }), scrollTo: (...a) => llamadas.push(a) });
  assert.deepEqual(llamadas, [[{ top: 0, behavior: 'auto' }]]);
  const fallback = [];
  subirAlInicio({ scrollTo: (...a) => { if (a.length === 1) throw new Error('opciones no admitidas'); fallback.push(a); } });
  assert.deepEqual(fallback, [[0, 0]]);
});
