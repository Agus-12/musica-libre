const {test}=require('node:test'); const assert=require('node:assert/strict');
const {crearBiblioteca,agruparBiblioteca}=require('../app/utils/biblioteca.cjs');
const f={item_type:'track',item_id:'123-0',name:'Canción',artist:'Artista',source:'itunes',extra_data:{album_id:'123',album_name:'Mi álbum',preview_url:'https://preview'}};
test('une descarga y corazón sin duplicar ni cambiar los favoritos',()=>{
 const desc={key:'otra',keys:['123-0','otra'],title:'Cancion',artist:'Artista',audio_url:'cache',album_id:'123',source:'itunes'};
 const lista=crearBiblioteca([f],[desc]); assert.equal(lista.length,1);assert.equal(lista[0].audio_url,'cache');assert.equal(lista[0].favoritos[0],f);
});
test('incluye descargas sin inventar corazones y no incluye canciones ajenas',()=>{
 const d={key:'d',title:'Descarga',artist:'Artista',audio_url:'cache',album_id:'123',album_name:'Mi álbum',source:'itunes'};
 const lista=crearBiblioteca([f],[d]); assert.equal(lista.length,2);assert.equal(lista[1].favoritos.length,0);
 const g=agruparBiblioteca(lista,[f]);assert.equal(g.albumes.length,1);assert.equal(g.albumes[0].canciones.length,2);assert.equal(g.artistas[0].canciones.length,2);
});
test('preserva artistas y álbumes marcados aunque no tengan canciones',()=>{
 const favs=[{item_type:'artist',item_id:'7',name:'Artista',source:'itunes'},{item_type:'album',item_id:'123',name:'Mi álbum',artist:'Artista',source:'itunes'}];
 const grupos=agruparBiblioteca([],favs);assert.equal(grupos.artistas.length,1);assert.equal(grupos.albumes.length,1);assert.equal(grupos.albumes[0].canciones.length,0);
});
test('sin datos de álbum no se inventa uno',()=>{
 const g=agruparBiblioteca([{key:'d',title:'Tema',artist:'Artista'}],[]);assert.equal(g.albumes[0].name,'Sin álbum identificado');
});
test('usa un archivo local de playlist para un favorito sin importar otras pistas de playlist',()=>{
 const g=crearBiblioteca([f],[],{'123-0':{audio_url:'cache'}}); assert.equal(g.length,1);assert.equal(g[0].audio_url,'cache');
});
test('no mezcla canciones diferentes por un id coincidente',()=>{
 const lista=crearBiblioteca([f],[{key:'123-0',title:'Otra canción',artist:'Otro artista',audio_url:'cache'}]); assert.equal(lista.length,2);
});
