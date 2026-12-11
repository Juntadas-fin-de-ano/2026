import { connection } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

/**
 * Frases y videos de la primera vuelta de los finalistas, para elegir en la segunda.
 * Público, pero nunca dice quién mandó cada uno. Vacío si no hay segunda vuelta abierta.
 */
export async function GET() {
  await connection();
  const sb = getSupabaseAdmin();
  const [settings, finalists] = await Promise.all([
    sb.from("settings").select("runoff_open").eq("id", 1).maybeSingle(),
    sb.from("runoff_finalists").select("award_id,candidate_id"),
  ]);
  const error = settings.error ?? finalists.error;
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!settings.data?.runoff_open || !finalists.data?.length) {
    return Response.json({ options: [] }, { headers: { "Cache-Control": "no-store" } });
  }

  const { data, error: e2 } = await sb
    .from("votes")
    .select("id,award_id,candidate_id,content_type,text,media_url")
    .neq("content_type", "none")
    .in("award_id", [...new Set(finalists.data.map((f) => f.award_id))])
    .order("created_at");
  if (e2) return Response.json({ error: e2.message }, { status: 500 });

  const ok = new Set(finalists.data.map((f) => `${f.award_id}:${f.candidate_id}`));
  const options = (data ?? []).filter(
    (v) => ok.has(`${v.award_id}:${v.candidate_id}`) && (v.content_type === "text" ? !!v.text?.trim() : !!v.media_url),
  );
  return Response.json({ options }, { headers: { "Cache-Control": "no-store" } });
}
