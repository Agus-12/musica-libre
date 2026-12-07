/* Mantener palabras como "live", "remix" y artistas invitados: son
   versiones distintas. No deduplicar solo por título o artista vacío. */
function normalizar(valor) {
  return String(valor || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}
function claves(item) {
  if (item.item_type !== "track") return [];
  const keys = [];
  const id = String(item.item_id || "").trim();
  const source = normalizar(item.source);
  const nombre = normalizar(item.name), artista = normalizar(item.artist);
  if (id && source) keys.push(`id:${source}:${id}`);
  if (nombre && artista) keys.push(`texto:${JSON.stringify([nombre, artista])}`);
  return keys;
}
function separarDuplicados(existentes, nuevos) {
  const vistas = new Set();
  for (const item of existentes) for (const clave of claves(item)) vistas.add(clave);
  const aceptados = [], duplicados = [];
  for (const item of nuevos) {
    const ks = claves(item);
    if (ks.some(k => vistas.has(k))) duplicados.push(item);
    else { aceptados.push(item); for (const k of ks) vistas.add(k); }
  }
  return { aceptados, duplicados };
}
module.exports = { separarDuplicados };
