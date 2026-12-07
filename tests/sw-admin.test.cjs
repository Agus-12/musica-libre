const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const sw = fs.readFileSync(path.join(__dirname,'../public/sw.js'),'utf8');

function entorno({offline = false, status = 200, fallar = false} = {}) {
  const listeners = {}, llamadas = [], cachesAbiertas = [];
  const context = {
    self: {addEventListener: (name, fn) => {listeners[name] = fn;}},
    URL, Response, Headers, console, Promise,
    setTimeout: (fn, ms) => { if (ms === 5000) throw new Error('No debe usar el timeout genérico de 5 s'); return setTimeout(fn,ms); },
    clearTimeout,
    caches: {open: async name => { cachesAbiertas.push(name); return {match: async () => offline ? new Response('1') : undefined, put: async () => {throw new Error('No cachear datos administrativos');}};}},
    fetch: async (req, opts) => {llamadas.push({req,opts}); if (fallar) throw new Error('dato privado'); return new Response('{"ok":true}',{status});},
  };
  vm.runInNewContext(sw, context);
  return { listeners, llamadas, cachesAbiertas };
}
async function pedir(e, path) {
  let promesa;
  e.listeners.fetch({request:{method:'GET',url:'https://example.invalid'+path,destination:'',mode:'cors'},respondWith(p) {promesa=p;}});
  assert.ok(promesa);
  return await promesa;
}
test('administración consulta la red sin límite genérico ni caché de datos privados', async () => {
  const e=entorno(); const r=await pedir(e,'/api/admin/estado?x=1');
  assert.equal(r.status,200); assert.equal(e.llamadas.length,1);
  assert.equal(e.llamadas[0].opts.cache,'no-store'); assert.deepEqual(e.cachesAbiertas,['ml-config']);
});
test('administración respeta el modo sin datos y conserva un 403 del servidor', async () => {
  const off=entorno({offline:true}); assert.equal((await pedir(off,'/api/admin/usuarios')).status,503); assert.equal(off.llamadas.length,0);
  const denegado=entorno({status:403}); assert.equal((await pedir(denegado,'/api/admin/usuarios')).status,403);
  const falla=entorno({fallar:true}); const res=await pedir(falla,'/api/admin/usuarios'); assert.equal(res.status,503); assert.doesNotMatch(await res.text(),/dato privado/);
});
