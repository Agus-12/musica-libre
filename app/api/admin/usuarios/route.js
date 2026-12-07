import { createClient } from "@/app/utils/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

function adminDb() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || !process.env.NEXT_PUBLIC_SUPABASE_URL) return null;
  return createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
async function isOwner() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return Boolean(user && process.env.ADMIN_USER_ID && user.id === process.env.ADMIN_USER_ID);
}
export async function GET() {
  if (!(await isOwner())) return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  const db = adminDb();
  if (!db) return NextResponse.json({ error: "Falta SUPABASE_SERVICE_ROLE_KEY" }, { status: 500 });
  // Las tres consultas son independientes: no hacer esperar una a otra.
  const [users, subsResult, presenciaResult] = await Promise.all([
    db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    db.from("suscripciones").select("user_id,plan,estado,vence_en,acceso_libre,aura_libre,limite_offline,actualizado"),
    db.from("presencia_usuarios").select("user_id,ultima_actividad,dispositivo,ruta"),
  ]);
  if (users.error) return NextResponse.json({ error: users.error.message }, { status: 500 });
  if (subsResult.error) return NextResponse.json({ error: subsResult.error.message }, { status: 500 });
  const subs = subsResult.data;
  const presencias = presenciaResult.data;
  const byId = new Map((subs || []).map(s => [s.user_id, s]));
  const now = Date.now();
  const presencia = new Map((presencias || []).map(p => [p.user_id, { ...p, en_linea: now - new Date(p.ultima_actividad).getTime() < 2 * 60 * 1000 }]));
  const usuarios = (users.data?.users || []).map(u => ({ user_id: u.id, email: u.email || "", creado_en: u.created_at, ...(byId.get(u.id) || { plan: "free", estado: "free", vence_en: null, acceso_libre: false, aura_libre: false, limite_offline: 50, actualizado: null }), presencia: presenciaResult.error ? null : (presencia.get(u.id) || { en_linea: false, ultima_actividad: null, dispositivo: "", ruta: "" }) }));
  return NextResponse.json({ usuarios }, { headers: { "Cache-Control": "private, no-store" } });
}
