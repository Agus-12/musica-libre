const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const script = path.join(__dirname, '..', 'servidor-casa', 'servidor.js');
async function puertoLibre() {
  const s = net.createServer();
  await new Promise((resolve, reject) => s.once('error', reject).listen(0, '127.0.0.1', resolve));
  const p = s.address().port;
  await new Promise(resolve => s.close(resolve));
  return p;
}
async function levantar(binario, callback) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aura-salud-'));
  const bin = path.join(dir, 'bin'); fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'yt-dlp'), binario, { mode: 0o755 });
  const port = await puertoLibre();
  const proc = spawn(process.execPath, [script], {
    stdio: 'ignore', env: { ...process.env, PORT: String(port), MUSICA_DIR: dir, MUSICA_BACKUP_DIR: '', MUSICA_TOKEN: '', PATH: bin + path.delimiter + process.env.PATH },
  });
  try {
    let response;
    for (let i=0; i<50; i++) {
      try { response = await fetch(`http://127.0.0.1:${port}/salud`); break; }
      catch { await new Promise(resolve => setTimeout(resolve, 50)); }
    }
    assert.ok(response, 'el servidor debe iniciar');
    await callback(await response.json());
  } finally { proc.kill('SIGTERM'); await new Promise(resolve => proc.once('exit', resolve)); fs.rmSync(dir, { recursive: true, force: true }); }
}
test('salud muestra código seguro sin exponer mensajes del proceso', async () => {
  await levantar('#!/bin/sh\necho "INFORMACION-PRIVADA-DE-PRUEBA" >&2\nexit 42\n', async d => {
    assert.equal(d.ytdlp, false);
    assert.deepEqual(d.ytdlp_diagnostico, { codigo: 42, senal: null, tiempo_agotado: false });
    assert.ok(!JSON.stringify(d).includes('INFORMACION-PRIVADA-DE-PRUEBA'));
  });
});
test('salud indica versión y no inventa diagnóstico si yt-dlp funciona', async () => {
  await levantar('#!/bin/sh\necho "test-version"\n', async d => {
    assert.equal(d.ytdlp, true); assert.equal(d.version, 'test-version'); assert.equal(d.ytdlp_diagnostico, null);
  });
});
