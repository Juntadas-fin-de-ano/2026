import type { AllData, Award, Candidate, Nomination, Vote } from "./types";

/** Algo que se puede votar: una persona o, en los premios con nominados, un video o sticker de alguien. */
export interface Option {
  /** Id del nominado si lo hay; si no, del candidato. */
  id: string;
  candidate: Candidate;
  nomination?: Nomination;
  /** Nombre del candidato; con número si es un nominado (una persona puede tener varios). */
  label: string;
}

export interface Tally extends Option {
  count: number;
}

export interface AwardResult {
  award: Award;
  /** 1 = primera vuelta, 2 = el resultado sale de la segunda vuelta. */
  round: 1 | 2;
  total: number;
  /** De más a menos votado. En primera vuelta, solo los que tienen votos; en segunda, todos los finalistas. */
  tally: Tally[];
  /** Resultado de la primera vuelta (igual a tally si round = 1). */
  firstRoundTally: Tally[];
  /** Los que se presentan en la gala: todos los nominados cargados, o los que recibieron votos. */
  nominees: Option[];
  /** Uno o más (empate). Vacío si nadie votó. */
  winners: Candidate[];
  isTie: boolean;
  /** Empataron en la segunda vuelta y lo definieron los votos de la primera. */
  wonByFirstRound: boolean;
  /** Estaba empatado y el ganador se eligió a mano en la gala. */
  chosen: boolean;
  /** Contenidos a mostrar en "¿Por qué ganó?": los de la primera vuelta, o el nominado ganador. */
  reasons: Vote[];
}

type VoteData = Pick<AllData, "votes" | "candidates" | "nominations">;

/** Todo lo que se puede votar en un premio. */
export function optionsOf(award: Award, data: Pick<VoteData, "candidates" | "nominations">): Option[] {
  if (!award.nominated) return data.candidates.map((c) => ({ id: c.id, candidate: c, label: c.name }));
  const byId = new Map(data.candidates.map((c) => [c.id, c]));
  return nominationsOf(award.id, data.nominations).flatMap((n, i) => {
    const candidate = byId.get(n.candidate_id);
    return candidate ? [{ id: n.id, candidate, nomination: n, label: `${candidate.name} (#${i + 1})` }] : [];
  });
}

export function nominationsOf(awardId: string, nominations: Nomination[]): Nomination[] {
  return nominations
    .filter((n) => n.award_id === awardId)
    .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at));
}

function tallyOf(votedIds: (string | null)[], options: Option[], include?: Set<string>): Tally[] {
  const counts = new Map<string, number>();
  for (const id of votedIds) if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  return options
    .filter((o) => (include ? include.has(o.id) : counts.has(o.id)))
    .map((o) => ({ ...o, count: counts.get(o.id) ?? 0 }))
    .sort((a, b) => b.count - a.count); // estable: a igual cantidad, queda el orden de las opciones
}

/** Qué eligió un voto: el nominado o la persona, según el premio. */
const choiceOf = (award: Award) => (v: { candidate_id: string; nomination_id: string | null }) =>
  award.nominated ? v.nomination_id : v.candidate_id;

/**
 * Quiénes pasan a la segunda vuelta: los 2 más votados, más todos los empatados
 * con el segundo lugar. Si solo uno recibió votos devuelve solo a ese
 * (el servidor le suma un rival al azar). Si nadie votó, vacío.
 */
/** Los empatados en el primer puesto, si los hay: van a la segunda vuelta. Vacío si hay un ganador claro. */
export function pickFinalists(award: Award, data: VoteData): Option[] {
  const t = tallyOf(data.votes.filter((v) => v.award_id === award.id).map(choiceOf(award)), optionsOf(award, data));
  const top = t.filter((x) => x.count > 0 && x.count === t[0].count);
  // Dos videos de la misma persona empatados no son empate: gana igual.
  return new Set(top.map((o) => o.candidate.id)).size > 1 ? top : [];
}

/** Los finalistas ya definidos de un premio (vacío si no está en segunda vuelta). */
export function finalistsOf(
  award: Award,
  data: Pick<AllData, "candidates" | "nominations" | "finalists" | "runoffNominees">,
): Option[] {
  const ids = new Set(
    award.nominated
      ? data.runoffNominees.filter((f) => f.award_id === award.id).map((f) => f.nomination_id)
      : data.finalists.filter((f) => f.award_id === award.id).map((f) => f.candidate_id),
  );
  return optionsOf(award, data).filter((o) => ids.has(o.id));
}

export function computeAwardResult(award: Award, data: AllData): AwardResult {
  const options = optionsOf(award, data);
  const choice = choiceOf(award);
  const awardVotes = data.votes.filter((v) => v.award_id === award.id);
  const firstRoundTally = tallyOf(awardVotes.map(choice), options);

  const finalistIds = new Set(finalistsOf(award, data).map((o) => o.id));
  const awardRunoff = data.runoffVotes.filter((v) => v.award_id === award.id);
  // Si hubo balotaje pero todavía nadie votó en él, se sigue mostrando la primera vuelta.
  const round: 1 | 2 = finalistIds.size > 0 && awardRunoff.length > 0 ? 2 : 1;

  const tally = round === 2 ? tallyOf(awardRunoff.map(choice), options, finalistIds) : firstRoundTally;
  const total = round === 2 ? awardRunoff.length : awardVotes.length;

  const max = tally[0]?.count ?? 0;
  let top: Option[] = max > 0 ? tally.filter((t) => t.count === max) : [];
  // Empate en segunda vuelta: gana el más votado en la primera. Si ahí también empataron, quedan empatados.
  let wonByFirstRound = false;
  if (round === 2 && top.length > 1) {
    const first = new Map(firstRoundTally.map((t) => [t.id, t.count]));
    const best = Math.max(...top.map((o) => first.get(o.id) ?? 0));
    top = top.filter((o) => (first.get(o.id) ?? 0) === best);
    wonByFirstRound = top.length === 1;
  }
  // Si siguió empatado y en la gala se eligió a uno, gana ese.
  const pick = data.settings.tiebreaks?.[award.id];
  const chosen = new Set(top.map((o) => o.candidate.id)).size > 1 && top.some((o) => o.candidate.id === pick);
  if (chosen) top = top.filter((o) => o.candidate.id === pick);
  // Una persona puede tener dos nominados empatados: gana una sola vez.
  const winners = [...new Map(top.map((o) => [o.candidate.id, o.candidate])).values()];

  return {
    award,
    round,
    total,
    tally,
    firstRoundTally,
    nominees: award.nominated ? options : firstRoundTally,
    winners,
    isTie: winners.length > 1,
    wonByFirstRound,
    chosen,
    reasons: award.nominated
      ? top.flatMap(nomineeAsReason)
      : voteReasons(awardVotes, winners, round === 2 ? awardRunoff : []),
  };
}

/** Frases y videos que mandaron para los ganadores. */
function voteReasons(votes: Vote[], winners: Candidate[], runoff: { vote_id: string | null }[]): Vote[] {
  const winnerIds = new Set(winners.map((w) => w.id));
  const withContent = votes.filter((v) => winnerIds.has(v.candidate_id) && hasContent(v));

  // En segunda vuelta se votan frases/videos: se muestra la más elegida (o las empatadas).
  const picks = new Map<string, number>();
  for (const r of runoff) if (r.vote_id) picks.set(r.vote_id, (picks.get(r.vote_id) ?? 0) + 1);
  const best = Math.max(0, ...withContent.map((v) => picks.get(v.id) ?? 0));
  if (best > 0) return withContent.filter((v) => (picks.get(v.id) ?? 0) === best);

  const featured = withContent.filter((v) => v.featured);
  return featured.length > 0 ? featured : withContent;
}

/** El video o sticker ganador, con la forma de un voto para mostrarlo en "¿Por qué ganó?". */
function nomineeAsReason({ nomination: n, candidate }: Option): Vote[] {
  if (!n) return [];
  return [
    {
      id: n.id,
      award_id: n.award_id,
      candidate_id: candidate.id,
      nomination_id: n.id,
      voter_name: candidate.name,
      content_type: n.media_type,
      text: null,
      media_url: n.media_url,
      featured: false,
      created_at: n.created_at,
    },
  ];
}

export function hasContent(v: Vote): boolean {
  if (v.content_type === "text") return !!v.text?.trim();
  if (v.content_type === "none") return false;
  return !!v.media_url;
}

export function computeAll(data: AllData): AwardResult[] {
  return data.awards.map((a) => computeAwardResult(a, data));
}
