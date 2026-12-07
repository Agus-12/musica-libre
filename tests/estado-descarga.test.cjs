const { test } = require('node:test');
const assert = require('node:assert/strict');
const { descargaTerminada } = require('../app/utils/estado-descarga.cjs');
test('descarga offline no termina por tener solo video o respuesta pendiente', () => {
  assert.equal(descargaTerminada({metadataGuardada:true,videoId:'abcdefghijk',guardadoOffline:false}), false);
  assert.equal(descargaTerminada({metadataGuardada:true,videoId:'abcdefghijk',pendiente:true,guardadoOffline:false}), false);
  assert.equal(descargaTerminada({metadataGuardada:true,guardadoOffline:true}), true);
});
test('tareas expresamente online terminan solo con video y sin pendiente', () => {
  assert.equal(descargaTerminada({metadataGuardada:true,onlineOnly:true,videoId:'abcdefghijk',pendiente:false}),true);
  assert.equal(descargaTerminada({metadataGuardada:true,onlineOnly:true,videoId:'abcdefghijk',pendiente:true}),false);
  assert.equal(descargaTerminada({metadataGuardada:true,onlineOnly:true}),false);
});
test('sin metadata persistida no informa éxito aunque se haya guardado audio', () => {
  assert.equal(descargaTerminada({guardadoOffline:true,metadataGuardada:false}),false);
});

test('las fallidas normales se reintentan incluso sin candidatas de reparación, hasta el límite', () => {
  const { reintentarDescargaNormal } = require('../app/utils/estado-descarga.cjs');
  assert.deepEqual(reintentarDescargaNormal({status:'failed', intentos:2}), {status:'pending', intentos:3});
  assert.deepEqual(reintentarDescargaNormal({status:'failed', intentos:4}), {status:'failed', intentos:4});
  assert.deepEqual(reintentarDescargaNormal({status:'failed', repair:true}), {status:'failed', repair:true});
  assert.deepEqual(reintentarDescargaNormal({status:'done'}), {status:'done'});
});
test('el motivo visible es acotado y distingue límite, sesión, preparación y guardado', () => {
  const { motivoDescarga } = require('../app/utils/estado-descarga.cjs');
  assert.match(motivoDescarga({metadataGuardada:true,limite:true}), /límite/);
  assert.match(motivoDescarga({metadataGuardada:true,httpStatus:401}), /sesión/);
  assert.match(motivoDescarga({metadataGuardada:true,pendiente:true}), /preparación/);
  assert.match(motivoDescarga({metadataGuardada:true,audioUrl:'https://example.invalid/?token=secreto'}), /guardar/);
  assert.doesNotMatch(motivoDescarga({metadataGuardada:true,audioUrl:'https://example.invalid/?token=secreto'}), /secreto|https/);
});
test('los errores antiguos no exponen URLs ni secretos en la interfaz', () => {
  const { motivoVisible } = require('../app/utils/estado-descarga.cjs');
  assert.equal(motivoVisible('falló https://example.invalid/?token=secreto'), 'No se pudo completar la descarga');
  assert.equal(motivoVisible('No se pudo obtener un archivo de audio'), 'No se pudo obtener un archivo de audio');
});
