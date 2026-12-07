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
