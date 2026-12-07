function buscarEnPlaylist(items, texto) {
  const normalizar = valor => String(valor || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const busqueda = normalizar(texto).trim();
  if (!busqueda) return items;
  return items.filter(item => normalizar(item.name).includes(busqueda) || normalizar(item.artist).includes(busqueda));
}
module.exports = { buscarEnPlaylist };
