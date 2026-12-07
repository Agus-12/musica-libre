function normalizar(valor) { return String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim(); }
function buscarBiblioteca(items, texto) {
 const q=normalizar(texto);
 if (!q) return items;
 return items.filter(x=>normalizar(x.name || x.title).includes(q) || normalizar(x.artist).includes(q));
}
module.exports = { buscarBiblioteca };
