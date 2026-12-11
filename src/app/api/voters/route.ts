import { connection } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

/** Quiénes ya votaron (solo nombres, nunca qué votaron). Público: lo usa la pantalla de votación. */
export async function GET(req: Request) {
  await connection();
  const round2 = new URL(req.url).searchParams.get("round") === "2";
  const { data, error } = await getSupabaseAdmin()
    .from(round2 ? "runoff_votes" : "votes")
    .select("voter_name");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const voters = [...new Set((data ?? []).map((r) => r.voter_name).filter(Boolean))];
  return Response.json({ voters }, { headers: { "Cache-Control": "no-store" } });
}
