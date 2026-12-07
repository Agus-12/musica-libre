// Desplaza la página sin cambiar la vista ni la reproducción.
function subirAlInicio(ventana) {
  if (!ventana || typeof ventana.scrollTo !== 'function') return;
  try {
    const reducir = typeof ventana.matchMedia === 'function' && ventana.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ventana.scrollTo({ top: 0, behavior: reducir ? 'auto' : 'smooth' });
  } catch {
    ventana.scrollTo(0, 0);
  }
}
module.exports = { subirAlInicio };
