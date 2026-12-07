const { test } = require('node:test');
const assert = require('node:assert/strict');
const { consultarPanel, estadoYtdlp } = require('../app/utils/panel-admin.cjs');
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: {'content-type':'application/json'} });

test('el panel no convierte errores ni respuestas inválidas en cero usuarios', async () => {
  const fallo = await consultarPanel(async () => json({error:'detalles confidenciales'}, 500), 'usuarios');
  assert.equal(fallo.ok, false);
  assert.doesNotMatch(fallo.error, /confidenciales/);
  assert.equal((await consultarPanel(async () => json({}), 'usuarios')).ok, false);
  const vacio = await consultarPanel(async () => json({usuarios:[]}), 'usuarios');
  assert.equal(vacio.ok, true); assert.deepEqual(vacio.datos, []);
});

test('protege permisos y distingue estado válido de respuesta inválida', async () => {
  const denegado = await consultarPanel(async () => json({error:'x'}, 403), 'estado');
  assert.equal(denegado.ok, false); assert.match(denegado.error, /permiso/);
  assert.equal((await consultarPanel(async () => json({error:'offline'}), 'estado')).ok, false);
  const estado = await consultarPanel(async () => json({web:'ok',mac:'ok',tunel:'respondiendo',salud:null}), 'estado');
  assert.equal(estado.ok, true); assert.equal(estado.datos.mac, 'ok');
});

test('una consulta que no responde se cancela sin revelar detalles', async () => {
  const r = await consultarPanel((_url, opts) => new Promise((_resolve, reject) => {
    opts.signal.addEventListener('abort', () => reject(new Error('secreto')));
  }), 'estado', {timeout: 20});
  assert.equal(r.ok, false); assert.match(r.error, /tardó demasiado/); assert.doesNotMatch(r.error, /secreto/);
});

test('no presenta éxito viejo de yt-dlp como comprobación actual', () => {
  assert.equal(estadoYtdlp(null, true).texto, 'Consultando…');
  assert.equal(estadoYtdlp(null, false).texto, 'Sin información');
  assert.equal(estadoYtdlp({ytdlp:true,ytdlp_verificando:true},false).texto,'Verificando…');
  assert.equal(estadoYtdlp({ytdlp:true,ytdlp_diagnostico:{tiempo_agotado:true}},false).texto,'Última revisión falló');
  assert.equal(estadoYtdlp({ytdlp:true,ytdlp_diagnostico:null},false).bueno,true);
});
