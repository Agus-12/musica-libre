const {test}=require('node:test'); const assert=require('node:assert/strict');
const {fotoExacta}=require('../app/utils/fotoArtista.cjs');
test('solo devuelve foto si el artista coincide exactamente',()=>{
 const results=[{name:'Camilo Sesto',picture_big:'otra'},{name:'Camilo',picture_big:'correcta'}];
 assert.equal(fotoExacta('Camilo',results),'correcta');
 assert.equal(fotoExacta('Camila',results),'');
});
test('tolera mayúsculas y acentos sin usar portadas de álbum',()=>{
 assert.equal(fotoExacta('José', [{name:'JOSE',picture_medium:'retrato'}]),'retrato');
 assert.equal(fotoExacta('José', [{name:'JOSE',cover_url:'album'}]),'');
});
