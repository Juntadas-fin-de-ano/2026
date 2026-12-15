import { isAdminKey } from "@/lib/adminAuth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

/** Todo el amigo invisible, quién le regala a quién incluido. Solo con ADMIN_KEY: lo usa la gala. */
export async function GET(req: Request) {
  if (!isAdminKey(req.headers.get("x-admin-key"))) {
    return Response.json({ error: "Clave de admin inválida." }, { status: 401 });
  }
  const sb = getSupabaseAdmin();
  const [gifts, candidates] = await Promise.all([
    sb.from("secret_gifts").select("giver_id,recipient_id,clue,description").order("created_at"),
    sb.from("candidates").select("id,name,photo_url,sort_order").order("sort_order").order("name"),
  ]);
  const error = gifts.error ?? candidates.error;
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json(
    { gifts: gifts.data ?? [], candidates: candidates.data ?? [] },
    { headers: { "Cache-Control": "no-store" } },
  );
}
