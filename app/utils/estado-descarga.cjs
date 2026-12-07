// Una descarga offline solo termina cuando el dispositivo guardó el audio.
// Para tareas explícitamente online basta un video disponible y no pendiente.
function descargaTerminada({ guardadoOffline, onlineOnly, videoId, pendiente, metadataGuardada }) {
  if (!metadataGuardada) return false;
  if (guardadoOffline) return true;
  return Boolean(onlineOnly && videoId && !pendiente);
}
module.exports = { descargaTerminada };
