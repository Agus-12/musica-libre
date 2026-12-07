// Controla el fin de cada reproducción sin avanzar dos veces si el evento
// ended y la recuperación al volver a la app llegan para la misma canción.
function crearControlFinAudio() {
  let activa = false;
  let finalizada = false;
  return {
    iniciar() { activa = true; finalizada = false; },
    pausar() { activa = false; },
    reanudar() { activa = true; if (finalizada) finalizada = false; },
    cancelar() { activa = false; finalizada = true; },
    puedeReanudar() { return activa && !finalizada; },
    finalizar() {
      if (!activa || finalizada) return false;
      finalizada = true;
      return true;
    },
  };
}
module.exports = { crearControlFinAudio };
