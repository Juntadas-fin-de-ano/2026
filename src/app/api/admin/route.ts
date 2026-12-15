import { CAPTION_MAX } from "@/lib/recap";
import { isAdminKey } from "@/lib/adminAuth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { pickFinalists } from "@/lib/results";
import type { Award, Candidate, Nomination, Vote } from "@/lib/types";

type Body =
  | { action: "setVotingOpen"; open: boolean }
  | { action: "setShow"; award: number; step: number; done?: string[] }
  | { action: "deleteVote"; id: string }
  | { action: "deleteVoterVotes"; voterName: string }
  | { action: "setFeatured"; id: string; featured: boolean }
  | { action: "saveCandidate"; id?: string; name: string; photo_url: string | null; sort_order: number }
  | { action: "deleteCandidate"; id: string }
  | {
      action: "saveAward";
      id?: string;
      title: string;
      description: string | null;
      emoji: string | null;
      sort_order: number;
      reason_mode?: string;
      nominated?: boolean;
    }
  | { action: "deleteAward"; id: string }
  | { action: "startRunoff" }
  | { action: "setTiebreak"; award_id: string; candidate_id: string | null }
  | { action: "setRunoffOpen"; open: boolean }
  | { action: "cancelRunoff" }
  | { action: "deleteRunoffVoterVotes"; voterName: string }
  | { action: "addRecapPhoto"; month: number; media_type?: "image" | "video"; url: string; sort_order: number }
  | { action: "setRecapCaption"; id: string; caption: string }
  | { action: "orderRecapPhotos"; ids: string[]; /** Si alguna viene de otro mes. */ month?: number }
  | { action: "deleteRecapPhoto"; id: string }
  | {
      action: "addNomination";
      award_id: string;
      candidate_id: string;
      media_type: string;
      media_url: string;
      sort_order: number;
    }
  | { action: "setNominationOwner"; id: string; candidate_id: string }
  | { action: "orderNominations"; ids: string[] }
  | { action: "deleteNomination"; id: string }
  | { action: "deleteGift"; giver_id: string };

function bad(msg: string, status = 400) {
  return Response.json({ error: msg }, { status });
}

export async function POST(req: Request) {
  if (!isAdminKey(req.headers.get("x-admin-key"))) return bad("Clave de admin inválida.", 401);

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return bad("JSON inválido.");
  }

  const sb = getSupabaseAdmin();
  const now = new Date().toISOString();
  let error: { message: string } | null = null;

  switch (body.action) {
    case "setVotingOpen":
      ({ error } = await sb
        .from("settings")
        .upsert({ id: 1, voting_open: !!body.open, updated_at: now }));
      break;
    case "setShow":
      ({ error } = await sb.from("settings").upsert({
        id: 1,
        show_award_index: Math.max(-2, Math.floor(body.award)),
        show_step: Math.max(0, Math.floor(body.step)),
        ...(Array.isArray(body.done)
          ? { show_done: body.done.filter((d) => typeof d === "string" && /^[0-9a-f-]{36}$/i.test(d)) }
          : {}),
        updated_at: now,
      }));
      break;
    case "deleteVote":
      ({ error } = await sb.from("votes").delete().eq("id", body.id));
      break;
    case "deleteVoterVotes":
      if (!body.voterName) return bad("Falta el nombre.");
      ({ error } = await sb.from("votes").delete().eq("voter_name", body.voterName));
      break;
    case "setFeatured":
      ({ error } = await sb.from("votes").update({ featured: !!body.featured }).eq("id", body.id));
      break;
    case "saveCandidate": {
      const row = {
        name: body.name.trim() || "Sin nombre",
        photo_url: body.photo_url || null,
        sort_order: body.sort_order ?? 0,
      };
      ({ error } = body.id
        ? await sb.from("candidates").update(row).eq("id", body.id)
        : await sb.from("candidates").insert(row));
      break;
    }
    case "deleteCandidate":
      ({ error } = await sb.from("candidates").delete().eq("id", body.id));
      break;
    case "saveAward": {
      const row = {
        title: body.title.trim() || "Premio sin nombre",
        description: body.description?.trim() || null,
        emoji: body.emoji?.trim() || null,
        sort_order: body.sort_order ?? 0,
        reason_mode: ["none", "text", "video", "text_video"].includes(body.reason_mode ?? "")
          ? body.reason_mode
          : "none",
        ...(typeof body.nominated === "boolean" ? { nominated: body.nominated } : {}),
      };
      ({ error } = body.id
        ? await sb.from("awards").update(row).eq("id", body.id)
        : await sb.from("awards").insert(row));
      break;
    }
    case "deleteAward":
      ({ error } = await sb.from("awards").delete().eq("id", body.id));
      break;
    case "startRunoff": {
      // Solo los premios empatados, y solo entre los empatados, con los votos de este momento.
      const [votes, candidates, awards, nominations] = await Promise.all([
        sb.from("votes").select("award_id,candidate_id,nomination_id"),
        sb.from("candidates").select("id,name,photo_url,sort_order").order("sort_order").order("name"),
        sb.from("awards").select("id,nominated"),
        sb.from("nominations").select("id,award_id,candidate_id,media_type,media_url,sort_order,created_at"),
      ]);
      error = votes.error ?? candidates.error ?? awards.error ?? nominations.error;
      if (error) break;
      const source = {
        votes: (votes.data ?? []) as Vote[],
        candidates: (candidates.data ?? []) as Candidate[],
        nominations: (nominations.data ?? []) as Nomination[],
      };
      const rows = ((awards.data ?? []) as Award[]).flatMap((a) => {
        return pickFinalists(a, source).map((option) => ({ award_id: a.id, option }));
      });
      if (rows.length === 0) return bad("No hay ningún empate: no hace falta segunda vuelta.");
      ({ error } = await sb.from("runoff_votes").delete().not("id", "is", null));
      if (error) break;
      ({ error } = await sb.from("runoff_finalists").delete().not("award_id", "is", null));
      if (error) break;
      ({ error } = await sb.from("runoff_nominees").delete().not("award_id", "is", null));
      if (error) break;
      const people = rows.filter((r) => !r.option.nomination);
      const nominees = rows.filter((r) => r.option.nomination);
      if (people.length > 0) {
        ({ error } = await sb
          .from("runoff_finalists")
          .insert(people.map((r) => ({ award_id: r.award_id, candidate_id: r.option.id }))));
        if (error) break;
      }
      if (nominees.length > 0) {
        ({ error } = await sb
          .from("runoff_nominees")
          .insert(nominees.map((r) => ({ award_id: r.award_id, nomination_id: r.option.id }))));
        if (error) break;
      }
      ({ error } = await sb
        .from("settings")
        .upsert({ id: 1, runoff_open: true, voting_open: false, tiebreaks: {}, updated_at: now }));
      break;
    }
    case "setTiebreak": {
      const uuid = /^[0-9a-f-]{36}$/i;
      if (!uuid.test(body.award_id ?? "") || (body.candidate_id !== null && !uuid.test(body.candidate_id ?? "")))
        return bad("Premio o candidato inválido.");
      const current = await sb.from("settings").select("tiebreaks").eq("id", 1).maybeSingle();
      if (current.error) {
        error = current.error;
        break;
      }
      const tiebreaks: Record<string, string> = { ...(current.data?.tiebreaks ?? {}) };
      if (body.candidate_id) tiebreaks[body.award_id] = body.candidate_id;
      else delete tiebreaks[body.award_id];
      ({ error } = await sb.from("settings").upsert({ id: 1, tiebreaks, updated_at: now }));
      break;
    }
    case "setRunoffOpen":
      ({ error } = await sb
        .from("settings")
        .upsert({ id: 1, runoff_open: !!body.open, updated_at: now }));
      break;
    case "cancelRunoff":
      ({ error } = await sb.from("settings").upsert({ id: 1, runoff_open: false, updated_at: now }));
      if (error) break;
      ({ error } = await sb.from("runoff_votes").delete().not("id", "is", null));
      if (error) break;
      ({ error } = await sb.from("runoff_finalists").delete().not("award_id", "is", null));
      if (error) break;
      ({ error } = await sb.from("runoff_nominees").delete().not("award_id", "is", null));
      break;
    case "deleteRunoffVoterVotes":
      if (!body.voterName) return bad("Falta el nombre.");
      ({ error } = await sb.from("runoff_votes").delete().eq("voter_name", body.voterName));
      break;
    case "addRecapPhoto":
      if (!Number.isInteger(body.month) || body.month < 1 || body.month > 12) return bad("Mes inválido.");
      if (body.media_type && !["image", "video"].includes(body.media_type)) return bad("Tipo de archivo inválido.");
      if (!/^https:\/\//.test(body.url ?? "")) return bad("Falta el archivo.");
      ({ error } = await sb
        .from("recap_photos")
        .insert({
          month: body.month,
          media_type: body.media_type ?? "image",
          url: body.url,
          sort_order: Math.floor(body.sort_order) || 0,
        }));
      break;
    case "setRecapCaption": {
      const caption = String(body.caption ?? "").replace(/\s+/g, " ").trim();
      if (caption.length > CAPTION_MAX) return bad(`La descripción puede tener hasta ${CAPTION_MAX} letras.`);
      ({ error } = await sb.from("recap_photos").update({ caption: caption || null }).eq("id", body.id));
      break;
    }
    case "addNomination":
      if (body.media_type !== "image" && body.media_type !== "video") return bad("Tipo de archivo inválido.");
      if (!/^https:\/\//.test(body.media_url ?? "")) return bad("Falta el archivo.");
      ({ error } = await sb.from("nominations").insert({
        award_id: body.award_id,
        candidate_id: body.candidate_id,
        media_type: body.media_type,
        media_url: body.media_url,
        sort_order: Math.floor(body.sort_order) || 0,
      }));
      break;
    case "setNominationOwner":
      ({ error } = await sb.from("nominations").update({ candidate_id: body.candidate_id }).eq("id", body.id));
      if (error) break;
      // Los votos que ya tenga pasan al nuevo dueño.
      ({ error } = await sb.from("votes").update({ candidate_id: body.candidate_id }).eq("nomination_id", body.id));
      break;
    case "deleteNomination":
      ({ error } = await sb.from("nominations").delete().eq("id", body.id));
      break;
    case "orderNominations":
    case "orderRecapPhotos": {
      if (!Array.isArray(body.ids)) return bad("Falta el orden.");
      const month = body.action === "orderRecapPhotos" ? body.month : undefined;
      if (month !== undefined && (!Number.isInteger(month) || month < 1 || month > 12)) return bad("Mes inválido.");
      const table = body.action === "orderNominations" ? "nominations" : "recap_photos";
      const updates = await Promise.all(
        body.ids.map((id, i) =>
          sb.from(table).update(month === undefined ? { sort_order: i } : { sort_order: i, month }).eq("id", id),
        ),
      );
      error = updates.find((u) => u.error)?.error ?? null;
      break;
    }
    case "deleteGift":
      ({ error } = await sb.from("secret_gifts").delete().eq("giver_id", body.giver_id));
      break;
    case "deleteRecapPhoto":
      ({ error } = await sb.from("recap_photos").delete().eq("id", body.id));
      break;
    default:
      return bad("Acción desconocida.");
  }

  if (error) return bad(error.message, 500);
  return Response.json({ ok: true });
}
