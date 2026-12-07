/* El porcentaje mide exclusivamente bytes recibidos por el dispositivo,
   no la búsqueda ni la descarga previa de YouTube a la Mac. */
async function guardarAudioConProgreso(cache, clave, respuesta, alProgreso) {
  const total = Number(respuesta.headers.get("content-length"));
  if (!respuesta.body || typeof ReadableStream === "undefined" || !Number.isFinite(total) || total <= 0) {
    await cache.put(clave, respuesta.clone());
    return;
  }
  const lector = respuesta.body.getReader();
  let recibidos = 0, ultimoPorcentaje = -1, ultimaActualizacion = 0;
  const medido = new ReadableStream({
    async pull(controller) {
      try {
        const { done, value } = await lector.read();
        if (done) {
          // No guardar audios truncados cuando se conoce su tamaño.
          if (recibidos !== total) throw new Error("Transferencia de audio incompleta");
          controller.close();
          return;
        }
        recibidos += value.byteLength;
        const porcentaje = Math.min(99, Math.floor(recibidos * 100 / total));
        const ahora = Date.now();
        if (porcentaje !== ultimoPorcentaje && (ahora - ultimaActualizacion >= 250 || porcentaje === 99)) {
          ultimoPorcentaje = porcentaje; ultimaActualizacion = ahora;
          alProgreso(porcentaje);
        }
        controller.enqueue(value);
      } catch (e) { controller.error(e); }
    },
    cancel(reason) { return lector.cancel(reason); },
  });
  await cache.put(clave, new Response(medido, { status: 200, headers: respuesta.headers }));
}
module.exports = { guardarAudioConProgreso };
