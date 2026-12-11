import type { Award, Candidate, Vote } from "./types";

export interface Tally {
  candidate: Candidate;
  count: number;
}

export interface AwardResult {
  award: Award;
  total: number;
  /** Candidatos con al menos un voto, de más a menos votado. */
  tally: Tally[];
  /** Uno o más (empate). Vacío si nadie votó. */
  winners: Candidate[];
  isTie: boolean;
  /** Contenidos a mostrar en "¿Por qué ganó?". */
  reasons: Vote[];
}

export function computeAwardResult(
  award: Award,
  votes: Vote[],
  candidates: Candidate[],
): AwardResult {
  const awardVotes = votes.filter((v) => v.award_id === award.id);
  const counts = new Map<string, number>();
  for (const v of awardVotes) counts.set(v.candidate_id, (counts.get(v.candidate_id) ?? 0) + 1);

  const tally: Tally[] = candidates
    .filter((c) => counts.has(c.id))
    .map((c) => ({ candidate: c, count: counts.get(c.id)! }))
    .sort((a, b) => b.count - a.count || a.candidate.sort_order - b.candidate.sort_order);

  const max = tally[0]?.count ?? 0;
  const winners = max > 0 ? tally.filter((t) => t.count === max).map((t) => t.candidate) : [];
  const winnerIds = new Set(winners.map((w) => w.id));

  const withContent = awardVotes.filter(
    (v) => winnerIds.has(v.candidate_id) && hasContent(v),
  );
  const featured = withContent.filter((v) => v.featured);
  const reasons = featured.length > 0 ? featured : withContent;

  return {
    award,
    total: awardVotes.length,
    tally,
    winners,
    isTie: winners.length > 1,
    reasons,
  };
}

export function hasContent(v: Vote): boolean {
  if (v.content_type === "text") return !!v.text?.trim();
  if (v.content_type === "none") return false;
  return !!v.media_url;
}

export function computeAll(awards: Award[], votes: Vote[], candidates: Candidate[]) {
  return awards.map((a) => computeAwardResult(a, votes, candidates));
}
