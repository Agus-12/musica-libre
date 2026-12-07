function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' '); }
function crearBiblioteca(favoritos, descargas, locales = {}) {
  const canciones = [], porNombre = new Map(), porId = new Map();
  function agregar(t) {
    const name = norm(t.title), artist = norm(t.artist);
    const texto = name && artist ? `${artist}|${name}` : '';
    const keys = [t.key, ...(t.keys || [])].filter(Boolean).map(String);
    const idCoincide = keys.map(k => porId.get(k)).find(x => x && (!name || !norm(x.title) || name === norm(x.title)) && (!artist || !norm(x.artist) || artist === norm(x.artist)));
    let previo = idCoincide || (texto && porNombre.get(texto));
    if (!previo) { previo = {...t, keys: [...keys], favoritos: t.favoritos || []}; canciones.push(previo); }
    else {
      previo.keys = [...new Set([...previo.keys, ...keys])];
      previo.favoritos = [...previo.favoritos, ...(t.favoritos || [])];
      if (t.audio_url) { previo.audio_url = t.audio_url; previo.video_id = t.video_id || previo.video_id; }
      for (const k of ['album_id','album_name','source','cover_url','preview_url','duration_ms','video_id']) if (!previo[k] && t[k]) previo[k] = t[k];
    }
    for (const k of keys) porId.set(k, previo);
    if (texto) porNombre.set(texto, previo);
  }
  for (const f of favoritos.filter(f=>f.item_type==='track')) {
    const keys = [String(f.item_id), `${f.artist||''} ${f.name||''}`.trim(), `${f.name||''} ${f.artist||''}`.trim()];
    const coincidencias = keys.map(k=>locales[k]).filter(e => e && (!e.name || norm(e.name) === norm(f.name)) && (!e.artist || !f.artist || norm(e.artist) === norm(f.artist)));
    const local = coincidencias.find(x=>x.audio_url) || coincidencias[0] || {};
    const inferred = /^([0-9]+)-[0-9]+$/.exec(String(f.item_id));
    agregar({key:String(f.item_id),title:f.name,artist:f.artist||'',cover_url:f.cover_url||'',source:f.source||'',album_id:String(f.extra_data?.album_id||local.album_id||inferred?.[1]||''),album_name:f.extra_data?.album_name||local.album_name||'',duration_ms:f.extra_data?.duration_ms||local.duration_ms||0,preview_url:f.extra_data?.preview_url||'',audio_url:local.audio_url||'',video_id:local.video_id||'', favoritos:[f]});
  }
  for (const d of descargas) agregar({...d, favoritos:[]});
  return canciones;
}
function agruparBiblioteca(canciones, favoritos, info = {}) {
  const albumes = new Map(), artistas = new Map();
  for (const f of favoritos.filter(x=>x.item_type==='album')) {
    const k = `${f.source||'itunes'}:${f.item_id}`;
    albumes.set(k, {key:k,id:String(f.item_id),source:f.source||'itunes',name:f.name,artist:f.artist||'',cover_url:f.cover_url||'',favorito:f,canciones:[]});
  }
  for (const f of favoritos.filter(x=>x.item_type==='artist')) {
    const k = norm(f.name);
    if (k) artistas.set(k, {key:k,name:f.name,cover_url:f.cover_url||'',favorito:f,canciones:[]});
  }
  for (const t of canciones) {
    const source = t.source||'itunes';
    const albumKey = t.album_id ? `${source}:${t.album_id}` : t.album_name ? `nombre:${norm(t.album_name)}|${norm(t.artist)}` : 'sin-album';
    let a = albumes.get(albumKey);
    if (!a) { const m=info[albumKey]||{}; a={key:albumKey,id:t.album_id||'',source,name:t.album_name||m.name||(t.album_id?'Álbum por identificar':'Sin álbum identificado'),artist:m.artist||t.artist||'',cover_url:m.cover_url||t.cover_url||'',canciones:[]};albumes.set(albumKey,a); }
    a.canciones.push(t);
    const nombre = t.artist || 'Artista desconocido'; const k = norm(nombre);
    let ar = artistas.get(k); if (!ar) { ar={key:k,name:nombre,cover_url:t.cover_url||'',canciones:[]};artistas.set(k,ar); }
    ar.canciones.push(t);
  }
  return {albumes:[...albumes.values()],artistas:[...artistas.values()]};
}
module.exports={crearBiblioteca,agruparBiblioteca};
