function normalizarNombre(valor) {
  return String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
}
function fotoExacta(nombre, artistas) {
  const buscado = normalizarNombre(nombre);
  if (!buscado || !Array.isArray(artistas)) return '';
  const encontrado = artistas.find(a => normalizarNombre(a.name) === buscado && (a.picture_big || a.picture_medium));
  return encontrado ? (encontrado.picture_big || encontrado.picture_medium) : '';
}
module.exports = { normalizarNombre, fotoExacta };
