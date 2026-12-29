const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const script = path.join(__dirname, '../servidor-casa/servidor.js');
async function puertoLibre() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

test('resolver limita la espera total incluso cuando la búsqueda de caché es lenta', async () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aura-espera-'));
  const hook=path.join(dir,'fetch-lento.cjs');
  fs.writeFileSync(hook, `const original = global.fetch; global.fetch = (url, options) => String(url).startsWith('https://music.youtube.com/') ? new Promise((resolve, reject) => { const timer = setTimeout(() => resolve({json: async () => ({})}), 4000); options?.signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new Error('aborted')); }); }) : original(url, options);`);
  const port=await puertoLibre();
  const child=spawn(process.execPath,['--require',hook,script],{stdio:'ignore',env:{...process.env,PORT:String(port),MUSICA_DIR:dir,MUSICA_BACKUP_DIR:'',MUSICA_TOKEN:'',MUSICA_PAUSA_MS:'0'}});
  try {
    let listo=false;
    for(let i=0;i<60;i++) {try {await fetch(`http://127.0.0.1:${port}/salud`);listo=true;break;}catch{await new Promise(r=>setTimeout(r,50));}}
    assert.ok(listo,'servidor inició');
    const inicio=Date.now();
    const r=await fetch(`http://127.0.0.1:${port}/resolver?q=prueba%20nueva&espera=0.2`,{signal:AbortSignal.timeout(2500)});
    assert.equal(r.status,202);
    assert.equal((await r.json()).estado,'descargando');
    assert.ok(Date.now()-inicio<2000,'no espera los 4 segundos de la búsqueda remota');
  } finally {
    child.kill('SIGTERM');
    if (child.exitCode === null) await new Promise(resolve=>child.once('exit',resolve));
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

test('versiones rechazadas siguen siendo invalidadas antes de buscar', async () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aura-rechazo-'));
  const port=await puertoLibre();
  const child=spawn(process.execPath,[script],{stdio:'ignore',env:{...process.env,PORT:String(port),MUSICA_DIR:dir,MUSICA_BACKUP_DIR:'',MUSICA_TOKEN:''}});
  try {
    let listo=false;
    for(let i=0;i<60;i++) {try {await fetch(`http://127.0.0.1:${port}/salud`);listo=true;break;}catch{await new Promise(r=>setTimeout(r,50));}}
    assert.ok(listo);
    const r=await fetch(`http://127.0.0.1:${port}/resolver?exacto=1&v=abcdefghijk&excluir=abcdefghijk&espera=0`);
    assert.equal(r.status,400);
  } finally {
    child.kill('SIGTERM');
    if (child.exitCode === null) await new Promise(resolve=>child.once('exit',resolve));
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

test('archivo verificado sigue sirviéndose sin cambiar su contenido', async () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'aura-verificada-'));
  const port=await puertoLibre();
  const archivo=path.join(dir,'1234567890abcdef.mp3');
  const datos=Buffer.alloc(12000, 7);
  fs.writeFileSync(archivo,datos);
  fs.writeFileSync(archivo+'.aura-video.json', JSON.stringify({video_id:'abcdefghijk'}));
  fs.writeFileSync(path.join(dir,'_verificadas.json'), JSON.stringify({'artista tema':{videoId:'abcdefghijk',id:'1234567890abcdef'}}));
  const child=spawn(process.execPath,[script],{stdio:'ignore',env:{...process.env,PORT:String(port),MUSICA_DIR:dir,MUSICA_BACKUP_DIR:'',MUSICA_TOKEN:''}});
  try {
    let listo=false;
    for(let i=0;i<60;i++) {try {await fetch(`http://127.0.0.1:${port}/salud`);listo=true;break;}catch{await new Promise(r=>setTimeout(r,50));}}
    assert.ok(listo);
    const r=await fetch(`http://127.0.0.1:${port}/resolver?q=artista%20tema&espera=1`);
    const body=await r.json();
    assert.equal(r.status,200); assert.equal(body.ok,true); assert.equal(body.video_id,'abcdefghijk'); assert.equal(body.identidad_confirmada,true);
    assert.deepEqual(fs.readFileSync(archivo),datos);
  } finally {
    child.kill('SIGTERM');
    if (child.exitCode === null) await new Promise(resolve=>child.once('exit',resolve));
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
