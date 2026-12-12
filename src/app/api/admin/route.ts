import { isAdminKey } from "@/lib/adminAuth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { pickFinalists } from "@/lib/results";
import type { Candidate, Vote } from "@/lib/types";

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
    }
  | { action: "deleteAward"; id: string }
  | { action: "startRunoff" }
  | { action: "setRunoffOpen"; open: boolean }
  | { action: "cancelRunoff" }
  | { action: "deleteRunoffVoterVotes"; voterName: string }
  | { action: "addRecapPhoto"; month: number; url: string; sort_order: number }
  | { action: "orderRecapPhotos"; ids: string[] }
  | { action: "deleteRecapPhoto"; id: string };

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
      // Arma los finalistas de todos los premios con los votos de este momento.
      const [votes, candidates, awards] = await Promise.all([
        sb.from("votes").select("award_id,candidate_id"),
        sb.from("candidates").select("id,name,photo_url,sort_order"),
        sb.from("awards").select("id"),
      ]);
      error = votes.error ?? candidates.error ?? awards.error;
      if (error) break;
      const all = (candidates.data ?? []) as Candidate[];
      const rows = (awards.data ?? []).flatMap((a) => {
        const picked = pickFinalists(a.id, (votes.data ?? []) as Vote[], all);
        // Si votaron a uno solo, se le suma un rival al azar.
        if (picked.length === 1) {
          const others = all.filter((c) => c.id !== picked[0].id);
          if (others.length > 0) picked.push(others[Math.floor(Math.random() * others.length)]);
        }
        return picked.length >= 2 ? picked.map((c) => ({ award_id: a.id, candidate_id: c.id })) : [];
      });
      if (rows.length === 0) return bad("Todavía no hay votos para armar la segunda vuelta.");
      ({ error } = await sb.from("runoff_votes").delete().not("id", "is", null));
      if (error) break;
      ({ error } = await sb.from("runoff_finalists").delete().not("award_id", "is", null));
      if (error) break;
      ({ error } = await sb.from("runoff_finalists").insert(rows));
      if (error) break;
      ({ error } = await sb
        .from("settings")
        .upsert({ id: 1, runoff_open: true, voting_open: false, updated_at: now }));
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
      break;
    case "deleteRunoffVoterVotes":
      if (!body.voterName) return bad("Falta el nombre.");
      ({ error } = await sb.from("runoff_votes").delete().eq("voter_name", body.voterName));
      break;
    case "addRecapPhoto":
      if (!Number.isInteger(body.month) || body.month < 1 || body.month > 12) return bad("Mes inválido.");
      if (!/^https:\/\//.test(body.url ?? "")) return bad("Falta la foto.");
      ({ error } = await sb
        .from("recap_photos")
        .insert({ month: body.month, url: body.url, sort_order: Math.floor(body.sort_order) || 0 }));
      break;
    case "orderRecapPhotos": {
      if (!Array.isArray(body.ids)) return bad("Falta el orden.");
      const updates = await Promise.all(
        body.ids.map((id, i) => sb.from("recap_photos").update({ sort_order: i }).eq("id", id)),
      );
      error = updates.find((u) => u.error)?.error ?? null;
      break;
    }
    case "deleteRecapPhoto":
      ({ error } = await sb.from("recap_photos").delete().eq("id", body.id));
      break;
    default:
      return bad("Acción desconocida.");
  }

  if (error) return bad(error.message, 500);
  return Response.json({ ok: true });
}
