import { createClient } from "@/app/utils/supabase/server";
import { NextResponse } from "next/server";
import { separarDuplicados } from "@/app/utils/duplicadosPlaylist.cjs";

// Playlists API
export async function GET(req) {
  const supabase = createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const p = req.nextUrl.searchParams;
  const playlistId = p.get("id");

  if (playlistId) {
    // Get single playlist with items
    const { data: playlist, error: plErr } = await supabase
      .from("playlists").select("*").eq("id", playlistId).single();
    if (plErr) return NextResponse.json({ error: plErr.message }, { status: 400 });

    const { data: items, error: itemsErr } = await supabase
      .from("playlist_items").select("*").eq("playlist_id", playlistId).order("added_at", { ascending: true });
    if (itemsErr) return NextResponse.json({ error: itemsErr.message }, { status: 400 });

    return NextResponse.json({ playlist, items: items || [] });
  }

  // Get all user playlists
  const { data, error } = await supabase
    .from("playlists").select("*").eq("user_id", user.id).order("updated_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ playlists: data });
}

export async function POST(req) {
  const supabase = createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const body = await req.json();
  const { action } = body;

  // Create playlist
  if (!action || action === "create") {
    const { name, description, is_public, cover_url } = body;
    if (!name) return NextResponse.json({ error: "Nombre requerido" }, { status: 400 });

    const { data, error } = await supabase.from("playlists").insert({
      user_id: user.id,
      name,
      description: description || "",
      is_public: is_public !== false,
      /* Portada al crear (p. ej. la imagen ORIGINAL de una playlist
         importada). Si no viene, la primera canción se la presta. */
      cover_url: cover_url || null,
    }).select().single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ playlist: data });
  }

  // Las dos rutas de agregar pasan por la misma comprobación, para que
  // canción individual y álbum completo respeten las mismas reglas.
  if (action === "add-items" || action === "add-item") {
    const { playlist_id } = body;
    const items = action === "add-items" ? body.items : [body];
    if (!playlist_id || !Array.isArray(items) || !items.length)
      return NextResponse.json({ error: "Faltan campos" }, { status: 400 });
    const { data: playlist, error: plError } = await supabase.from("playlists")
      .select("id, cover_url").eq("id", playlist_id).eq("user_id", user.id).maybeSingle();
    if (plError) return NextResponse.json({ error: plError.message }, { status: 400 });
    if (!playlist) return NextResponse.json({ error: "No tienes permiso para modificar esta playlist" }, { status: 403 });

    const ahora = Date.now();
    const filas = items.slice(0, 300).map((it, indice) => ({
      playlist_id,
      item_type: it.item_type || "track",
      item_id: String(it.item_id || ""),
      name: it.name || "",
      artist: it.artist || "",
      cover_url: it.cover_url || "",
      source: it.source || "deezer",
      extra_data: it.extra_data || {},
      ...(body.ordenar_items ? { added_at: new Date(ahora + indice).toISOString() } : {}),
    })).filter(f => f.item_id && f.name);
    if (!filas.length) return NextResponse.json({ error: "Sin canciones válidas" }, { status: 400 });

    // Supabase suele limitar cada respuesta a 1000 filas: recorrer todas
    // para no dejar de detectar duplicados en playlists grandes.
    const existentes = [];
    const pagina = 500;
    for (let desde = 0; ; desde += pagina) {
      const { data, error } = await supabase.from("playlist_items")
        .select("item_type,item_id,name,artist,source").eq("playlist_id", playlist_id)
        .order("id").range(desde, desde + pagina - 1);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      existentes.push(...(data || []));
      if (!data || data.length < pagina) break;
    }
    const { aceptados, duplicados } = separarDuplicados(existentes, filas);
    if (!aceptados.length) return NextResponse.json(action === "add-item"
      ? { item: null, duplicado: true }
      : { agregados: 0, duplicados: duplicados.length });

    const { data, error } = await supabase.from("playlist_items").insert(aceptados).select();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await supabase.from("playlists").update({ updated_at: new Date().toISOString() }).eq("id", playlist_id).eq("user_id", user.id);
    const cover = aceptados.find(f => f.cover_url)?.cover_url;
    if (cover && !playlist.cover_url) await supabase.from("playlists").update({ cover_url: cover }).eq("id", playlist_id).eq("user_id", user.id);
    return NextResponse.json(action === "add-item"
      ? { item: data?.[0] || null, duplicado: false }
      : { agregados: (data || []).length, duplicados: duplicados.length });
  }

  // Update playlist
  if (action === "update") {
    const { playlist_id, name, description, is_public, cover_url } = body;
    if (!playlist_id) return NextResponse.json({ error: "playlist_id requerido" }, { status: 400 });

    const updates = { updated_at: new Date().toISOString() };
    if (name !== undefined) updates.name = name;
    if (description !== undefined) updates.description = description;
    if (is_public !== undefined) updates.is_public = is_public;
    if (cover_url !== undefined) updates.cover_url = cover_url;

    const { data, error } = await supabase.from("playlists").update(updates).eq("id", playlist_id).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ playlist: data });
  }

  return NextResponse.json({ error: "Acción no válida" }, { status: 400 });
}

export async function DELETE(req) {
  const supabase = createClient();
  const { data: { user }, error: authErr } = await supabase.auth.getUser();
  if (authErr || !user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const body = await req.json();
  const { action, playlist_id, item_id } = body;

  // Delete entire playlist
  if (!action || action === "delete-playlist") {
    if (!playlist_id) return NextResponse.json({ error: "playlist_id requerido" }, { status: 400 });
    const { error } = await supabase.from("playlists").delete().eq("id", playlist_id).eq("user_id", user.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  // Remove item from playlist
  if (action === "remove-item") {
    if (!item_id) return NextResponse.json({ error: "item_id requerido" }, { status: 400 });
    const { error } = await supabase.from("playlist_items").delete().eq("id", item_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Acción no válida" }, { status: 400 });
}
