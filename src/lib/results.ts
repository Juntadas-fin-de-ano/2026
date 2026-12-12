import type { AllData, Award, Candidate, Finalist, RunoffVote, Vote } from "./types";

export interface Tally {
  candidate: Candidate;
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
  /** Uno o más (empate). Vacío si nadie votó. */
  winners: Candidate[];
  isTie: boolean;
  /** Empataron en la segunda vuelta y lo definieron los votos de la primera. */
  wonByFirstRound: boolean;
  /** Contenidos a mostrar en "¿Por qué ganó?" (siempre de la primera vuelta). */
  reasons: Vote[];
}

function tallyOf(
  ids: { candidate_id: string }[],
  candidates: Candidate[],
  include?: Set<string>,
): Tally[] {
  const counts = new Map<string, number>();
  for (const v of ids) counts.set(v.candidate_id, (counts.get(v.candidate_id) ?? 0) + 1);
  return candidates
    .filter((c) => (include ? include.has(c.id) : counts.has(c.id)))
    .map((c) => ({ candidate: c, count: counts.get(c.id) ?? 0 }))
    .sort((a, b) => b.count - a.count || a.candidate.sort_order - b.candidate.sort_order);
}

/**
 * Quiénes pasan a la segunda vuelta: los 2 más votados, más todos los empatados
 * con el segundo lugar. Si solo una persona recibió votos devuelve solo a esa
 * (el servidor le suma un rival al azar). Si nadie votó, vacío.
 */
export function pickFinalists(awardId: string, votes: Vote[], candidates: Candidate[]): Candidate[] {
  const t = tallyOf(
    votes.filter((v) => v.award_id === awardId),
    candidates,
  );
  if (t.length < 2) return t.map((x) => x.candidate);
  const cutoff = t[1].count;
  return t.filter((x) => x.count >= cutoff).map((x) => x.candidate);
}

export function computeAwardResult(
  award: Award,
  votes: Vote[],
  candidates: Candidate[],
  finalists: Finalist[] = [],
  runoffVotes: RunoffVote[] = [],
): AwardResult {
  const awardVotes = votes.filter((v) => v.award_id === award.id);
  const firstRoundTally = tallyOf(awardVotes, candidates);

  const finalistIds = new Set(finalists.filter((f) => f.award_id === award.id).map((f) => f.candidate_id));
  const awardRunoff = runoffVotes.filter((v) => v.award_id === award.id);
  // Si hubo balotaje pero todavía nadie votó en él, se sigue mostrando la primera vuelta.
  const round: 1 | 2 = finalistIds.size > 0 && awardRunoff.length > 0 ? 2 : 1;

  const tally = round === 2 ? tallyOf(awardRunoff, candidates, finalistIds) : firstRoundTally;
  const total = round === 2 ? awardRunoff.length : awardVotes.length;

  const max = tally[0]?.count ?? 0;
  let winners = max > 0 ? tally.filter((t) => t.count === max).map((t) => t.candidate) : [];
  // Empate en segunda vuelta: gana el más votado en la primera. Si ahí también empataron, quedan empatados.
  let wonByFirstRound = false;
  if (round === 2 && winners.length > 1) {
    const first = new Map(firstRoundTally.map((t) => [t.candidate.id, t.count]));
    const best = Math.max(...winners.map((w) => first.get(w.id) ?? 0));
    winners = winners.filter((w) => (first.get(w.id) ?? 0) === best);
    wonByFirstRound = winners.length === 1;
  }
  const winnerIds = new Set(winners.map((w) => w.id));

  const withContent = awardVotes.filter((v) => winnerIds.has(v.candidate_id) && hasContent(v));
  const featured = withContent.filter((v) => v.featured);
  let reasons = featured.length > 0 ? featured : withContent;

  // En segunda vuelta se votan frases/videos: se muestra la más elegida (o las empatadas).
  if (round === 2) {
    const picks = new Map<string, number>();
    for (const r of awardRunoff) if (r.vote_id) picks.set(r.vote_id, (picks.get(r.vote_id) ?? 0) + 1);
    const top = Math.max(0, ...withContent.map((v) => picks.get(v.id) ?? 0));
    if (top > 0) reasons = withContent.filter((v) => (picks.get(v.id) ?? 0) === top);
  }

  return {
    award,
    round,
    total,
    tally,
    firstRoundTally,
    winners,
    isTie: winners.length > 1,
    wonByFirstRound,
    reasons,
  };
}

export function hasContent(v: Vote): boolean {
  if (v.content_type === "text") return !!v.text?.trim();
  if (v.content_type === "none") return false;
  return !!v.media_url;
}

export function computeAll(data: AllData): AwardResult[] {
  return data.awards.map((a) =>
    computeAwardResult(a, data.votes, data.candidates, data.finalists, data.runoffVotes),
  );
}
