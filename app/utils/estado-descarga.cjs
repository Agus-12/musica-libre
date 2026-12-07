// Una descarga offline solo termina cuando el dispositivo guardó el audio.
// Para tareas explícitamente online basta un video disponible y no pendiente.
function descargaTerminada({ guardadoOffline, onlineOnly, videoId, pendiente, metadataGuardada }) {
  if (!metadataGuardada) return false;
  if (guardadoOffline) return true;
  return Boolean(onlineOnly && videoId && !pendiente);
}
// El reintento de una descarga normal no depende de que existan
// candidatas a reparación en la biblioteca.
function reintentarDescargaNormal(t) {
  if (t.status !== "failed" || t.repair || (t.intentos || 0) >= 4) return t;
  return { ...t, status: "pending", intentos: (t.intentos || 0) + 1 };
}

// Mensajes acotados: nunca reflejar detalles arbitrarios del servidor,
// que podrían contener URLs o datos de configuración.
function motivoDescarga({ metadataGuardada, pendiente, limite, audioUrl, httpStatus }) {
  if (!metadataGuardada) return "No se pudo registrar la descarga en el dispositivo";
  if (httpStatus === 401) return "La sesión no está disponible; inicia sesión de nuevo";
  if (httpStatus === 429) return "Demasiadas solicitudes; espera antes de intentar otra vez";
  if (limite) return "Se alcanzó el límite de descargas sin internet";
  if (pendiente) return "Aún no se confirmó que la preparación haya terminado";
  if (audioUrl) return "No se pudo guardar o registrar el audio en el dispositivo";
  return "No se pudo obtener un archivo de audio";
}
function motivoVisible(texto) {
  const seguros = [
    "No se pudo registrar la descarga en el dispositivo",
    "La sesión no está disponible; inicia sesión de nuevo",
    "Demasiadas solicitudes; espera antes de intentar otra vez",
    "Se alcanzó el límite de descargas sin internet",
    "Aún no se confirmó que la preparación haya terminado",
    "No se pudo guardar o registrar el audio en el dispositivo",
    "No se pudo obtener un archivo de audio",
    "No se pudo completar la descarga",
  ];
  return seguros.includes(texto) ? texto : "No se pudo completar la descarga";
}
module.exports = { descargaTerminada, reintentarDescargaNormal, motivoDescarga, motivoVisible };
