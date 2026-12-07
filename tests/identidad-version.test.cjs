const { test } = require('node:test');
const assert = require('node:assert/strict');
const { idVersionReproducida, aceptableComoAlternativa } = require('../app/utils/identidad-version.cjs');
test('el ID de búsqueda antiguo no identifica el audio descargado', () => {
  const item = {key:'k', audio_url:'archivo', video_id:'abcdefghijk'};
  assert.equal(idVersionReproducida(item,{k:{audio_url:'archivo',video_id:'abcdefghijk'}}),'');
  assert.equal(idVersionReproducida(item,{k:{audio_url:'archivo',audio_video_id:'12345678901'}}),'12345678901');
  assert.equal(idVersionReproducida({...item,audio_url:''},{}),'abcdefghijk');
});
test('solo acepta otra versión si la Mac confirma exactamente el video no rechazado', () => {
  const old='abcdefghijk', next='12345678901';
  assert.equal(aceptableComoAlternativa(next,[old],{video_id:next,identidad_confirmada:true}),true);
  assert.equal(aceptableComoAlternativa(next,[old],{video_id:old,identidad_confirmada:true}),false);
  assert.equal(aceptableComoAlternativa(next,[old],{video_id:next}),false);
  assert.equal(aceptableComoAlternativa(old,[old],{video_id:old,identidad_confirmada:true}),false);
});
