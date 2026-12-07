const {test}=require('node:test');const assert=require('node:assert/strict');const {buscarBiblioteca}=require('../app/utils/buscarBiblioteca.cjs');
test('busca álbum o artista sin distinguir acentos y mayúsculas',()=>{
 const a=[{name:'Corazón',artist:'Cantante'},{name:'Otro',artist:'José'}];
 assert.deepEqual(buscarBiblioteca(a,' corazon '),[a[0]]);assert.deepEqual(buscarBiblioteca(a,'jose'),[a[1]]);assert.deepEqual(buscarBiblioteca(a,'ninguno'),[]);
});
test('busca canciones sin alterar la lista y devuelve todo sin filtro',()=>{
 const a=[{title:'Una canción',artist:'Artista'},{title:'Dos',artist:'Alguien'}];
 assert.deepEqual(buscarBiblioteca(a,'cancion'),[a[0]]);assert.equal(buscarBiblioteca(a,' '),a);
});
