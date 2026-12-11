import { connection } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

/** Quiénes ya votaron (solo nombres, nunca qué votaron). Público: lo usa la pantalla de votación. */
export async function GET() {
  await connection();
  const { data, error } = await getSupabaseAdmin().from("votes").select("voter_name");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const voters = [...new Set((data ?? []).map((r) => r.voter_name).filter(Boolean))];
  return Response.json({ voters }, { headers: { "Cache-Control": "no-store" } });
}
