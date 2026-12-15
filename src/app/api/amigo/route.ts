import { connection } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { CLUE_MAX, DESCRIPTION_MAX, statusOf } from "@/lib/amigo";

const UUID = /^[0-9a-f-]{36}$/i;

/** Quiénes ya eligieron (nunca a quién). Público: lo usa la pantalla del amigo invisible. */
export async function GET() {
  await connection();
  const sb = getSupabaseAdmin();
  const [gifts, candidates] = await Promise.all([
    sb.from("secret_gifts").select("giver_id,recipient_id"),
    sb.from("candidates").select("id"),
  ]);
  const error = gifts.error ?? candidates.error;
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json(
    statusOf(gifts.data ?? [], (candidates.data ?? []).map((c) => c.id)),
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Guarda a quién le regala cada uno y su pista. Una vez por persona. */
export async function POST(req: Request) {
  let body: { giver_id?: string; recipient_id?: string; clue?: string; description?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "JSON inválido." }, { status: 400 });
  }
  const clue = String(body.clue ?? "").replace(/\s+/g, " ").trim();
  const description = String(body.description ?? "").replace(/\s+/g, " ").trim();
  if (!UUID.test(body.giver_id ?? "") || !UUID.test(body.recipient_id ?? ""))
    return Response.json({ error: "Falta elegir quién sos o a quién le regalás." }, { status: 400 });
  if (body.giver_id === body.recipient_id)
    return Response.json({ error: "No te podés regalar a vos mismo." }, { status: 400 });
  if (clue.length < 3) return Response.json({ error: "Escribí una pista." }, { status: 400 });
  if (description.length > DESCRIPTION_MAX)
    return Response.json({ error: `La descripción del regalo puede tener hasta ${DESCRIPTION_MAX} letras.` }, { status: 400 });
  if (clue.length > CLUE_MAX)
    return Response.json({ error: `La pista puede tener hasta ${CLUE_MAX} letras.` }, { status: 400 });

  const { error } = await getSupabaseAdmin()
    .from("secret_gifts")
    .insert({ giver_id: body.giver_id, recipient_id: body.recipient_id, clue, description: description || null });
  if (error?.code === "23505")
    return Response.json({ error: "Ya elegiste. Si te equivocaste, pedile al organizador que lo borre." }, { status: 409 });
  if (error?.code === "23503") return Response.json({ error: "Esa persona no existe." }, { status: 400 });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
