function idValido(id) { return /^[\w-]{11}$/.test(String(id || '')); }
function idVersionReproducida(item, locales) {
  if (!item) return '';
  if (!item.audio_url) return idValido(item.video_id) ? item.video_id : '';
  const keys = [...(item.keys || []), item.key].filter(Boolean);
  for (const key of keys) {
    const e = (locales || {})[String(key)];
    if (e && e.audio_url === item.audio_url && idValido(e.audio_video_id)) return e.audio_video_id;
  }
  return idValido(item.audio_video_id) ? item.audio_video_id : '';
}
function aceptableComoAlternativa(requested, excluded, result) {
  return idValido(requested) && !(excluded || []).includes(requested) && result?.identidad_confirmada === true && result.video_id === requested;
}
module.exports = { idValido, idVersionReproducida, aceptableComoAlternativa };
