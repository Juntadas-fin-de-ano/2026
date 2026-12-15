import { isAdminKey } from "@/lib/adminAuth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { DEFAULT_SETTINGS } from "@/lib/data";

/** Todos los datos, votos incluidos. Solo con ADMIN_KEY (los votos no se leen con la anon key). */
export async function GET(req: Request) {
  if (!isAdminKey(req.headers.get("x-admin-key"))) {
    return Response.json({ error: "Clave de admin inválida." }, { status: 401 });
  }
  const sb = getSupabaseAdmin();
  const [candidates, awards, votes, settings, finalists, runoffVotes, recapPhotos, nominations, runoffNominees] = await Promise.all([
    sb.from("candidates").select("id,name,photo_url,sort_order").order("sort_order").order("name"),
    sb.from("awards").select("id,title,description,emoji,sort_order,reason_mode,nominated").order("sort_order").order("title"),
    sb.from("votes").select("*").order("created_at"),
    sb.from("settings").select("id,voting_open,runoff_open,show_award_index,show_step,show_done,tiebreaks").eq("id", 1).maybeSingle(),
    sb.from("runoff_finalists").select("award_id,candidate_id"),
    sb.from("runoff_votes").select("id,award_id,candidate_id,voter_name,vote_id,nomination_id,created_at").order("created_at"),
    sb.from("recap_photos").select("id,month,media_type,url,caption,sort_order").order("month").order("sort_order"),
    sb.from("nominations").select("id,award_id,candidate_id,media_type,media_url,sort_order,created_at"),
    sb.from("runoff_nominees").select("award_id,nomination_id"),
  ]);
  const error =
    candidates.error ?? awards.error ?? votes.error ?? settings.error ?? finalists.error ?? runoffVotes.error ?? recapPhotos.error ?? nominations.error ?? runoffNominees.error;
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json(
    {
      candidates: candidates.data ?? [],
      awards: awards.data ?? [],
      votes: votes.data ?? [],
      settings: settings.data ?? DEFAULT_SETTINGS,
      finalists: finalists.data ?? [],
      runoffVotes: runoffVotes.data ?? [],
      recapPhotos: recapPhotos.data ?? [],
      nominations: nominations.data ?? [],
      runoffNominees: runoffNominees.data ?? [],
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
