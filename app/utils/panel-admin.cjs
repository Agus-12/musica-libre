// Nunca convertir una respuesta fallida o inválida en cero usuarios.
// Los errores son mensajes seguros: no exponemos detalles del servidor.
async function consultarPanel(fetchFn, seccion, opciones = {}) {
  const nombre = seccion === 'estado' ? 'estado' : 'usuarios';
  const controlador = new AbortController();
  const timer = setTimeout(() => controlador.abort(), opciones.timeout || 20000);
  try {
    const r = await fetchFn('/api/admin/' + nombre + '?x=' + Date.now(), {
      cache: 'no-store', signal: controlador.signal,
    });
    if (r.status === 401 || r.status === 403) return { ok: false, error: 'Esta cuenta no tiene permiso de administración o la sesión expiró.' };
    if (!r.ok) return { ok: false, error: 'No se pudo consultar ' + (nombre === 'estado' ? 'el estado del sistema' : 'los usuarios') + '. Intenta actualizar.' };
    let datos;
    try { datos = await r.json(); } catch { return { ok: false, error: 'La respuesta del panel no es válida. Intenta actualizar.' }; }
    if (nombre === 'estado' && (!datos || datos.web !== 'ok' || typeof datos.mac !== 'string' || typeof datos.tunel !== 'string')) return { ok: false, error: 'La respuesta del panel no es válida. Intenta actualizar.' };
    if (nombre === 'usuarios' && (!datos || !Array.isArray(datos.usuarios))) return { ok: false, error: 'La respuesta del panel no es válida. Intenta actualizar.' };
    return { ok: true, datos: nombre === 'usuarios' ? datos.usuarios : datos };
  } catch {
    const texto = controlador.signal.aborted ? 'La consulta tardó demasiado. Intenta actualizar.' : 'No se pudo conectar. Revisa la conexión e intenta actualizar.';
    return { ok: false, error: texto };
  } finally { clearTimeout(timer); }
}

function estadoYtdlp(salud, esperando) {
  if (!salud) return { texto: esperando ? 'Consultando…' : 'Sin información', bueno: false };
  if (salud.ytdlp_verificando) return { texto: 'Verificando…', bueno: false };
  if (salud.ytdlp_diagnostico) return { texto: 'Última revisión falló', bueno: false };
  return salud.ytdlp ? { texto: 'Funcionando', bueno: true } : { texto: 'Sin señal', bueno: false };
}
module.exports = { consultarPanel, estadoYtdlp };
