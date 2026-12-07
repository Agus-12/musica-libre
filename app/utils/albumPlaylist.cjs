/* Misma clave que usa el detalle del álbum para las pistas sin ID. */
function pistasParaPlaylist(album, item) {
  if (!album || !Array.isArray(album.tracks) || !album.tracks.length)
    throw new Error("No se pudieron obtener las canciones del álbum. Inténtalo de nuevo.");
  if (album.total_tracks && album.tracks.length < Number(album.total_tracks))
    throw new Error(`Solo se encontraron ${album.tracks.length} de ${album.total_tracks} canciones. Inténtalo más tarde para agregar el álbum completo.`);
  if (album.tracks.length > 300)
    throw new Error("Este álbum tiene más de 300 canciones y todavía no se puede agregar completo.");
  if (album.tracks.some(t => !t.name || !t.name.trim()))
    throw new Error("Faltan datos de algunas canciones. Inténtalo de nuevo.");
  return album.tracks.map((t, i) => ({
    item_type: "track",
    item_id: String(t.id || `${album.id || item.item_id}-${i}`),
    name: t.name,
    artist: t.artist || album.artist || item.artist || "",
    cover_url: album.cover_xl || album.cover_big || album.cover_medium || item.cover_url || "",
    source: album.source || item.source || "itunes",
    extra_data: { album_id: String(album.id || item.item_id), preview_url: t.preview_url || "", duration_ms: t.duration_ms || 0 },
  }));
}
module.exports = { pistasParaPlaylist };
