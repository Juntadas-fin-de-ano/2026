export const STEPS = ["intro", "description", "nominees", "drumroll", "reveal", "why"] as const;
export type StepName = (typeof STEPS)[number];

export const STEP_LABELS: Record<StepName, string> = {
  intro: "Presentación del premio",
  description: "La descripción, en voz alta",
  nominees: "Los nominados",
  drumroll: "Redoble de tambores",
  reveal: "¡El ganador!",
  why: "¿Por qué ganó?",
};

export interface ShowPos {
  award: number;
  step: number;
}

export function stepName(step: number): StepName {
  return STEPS[Math.max(0, Math.min(STEPS.length - 1, step))];
}

export function isFinal(pos: ShowPos, awardsCount: number): boolean {
  return pos.award >= awardsCount;
}

/** Pasos que se saltean (por ejemplo, la descripción de un premio que no tiene). */
export type SkipFn = (pos: ShowPos) => boolean;

function rawNext(pos: ShowPos, awardsCount: number): ShowPos {
  if (isFinal(pos, awardsCount)) return pos;
  if (pos.step < STEPS.length - 1) return { award: pos.award, step: pos.step + 1 };
  return { award: pos.award + 1, step: 0 };
}

function rawPrev(pos: ShowPos, awardsCount: number): ShowPos {
  if (isFinal(pos, awardsCount)) {
    return awardsCount > 0 ? { award: awardsCount - 1, step: STEPS.length - 1 } : pos;
  }
  if (pos.step > 0) return { award: pos.award, step: pos.step - 1 };
  if (pos.award > 0) return { award: pos.award - 1, step: STEPS.length - 1 };
  return pos;
}

export function nextPos(pos: ShowPos, awardsCount: number, skip?: SkipFn): ShowPos {
  let p = rawNext(pos, awardsCount);
  while (skip && !isFinal(p, awardsCount) && skip(p)) p = rawNext(p, awardsCount);
  return p;
}

export function prevPos(pos: ShowPos, awardsCount: number, skip?: SkipFn): ShowPos {
  let p = rawPrev(pos, awardsCount);
  while (skip && skip(p)) {
    const q = rawPrev(p, awardsCount);
    if (q.award === p.award && q.step === p.step) break;
    p = q;
  }
  return p;
}

export function clampPos(pos: ShowPos, awardsCount: number): ShowPos {
  const award = Math.max(0, Math.min(awardsCount, pos.award));
  const step = award >= awardsCount ? 0 : Math.max(0, Math.min(STEPS.length - 1, pos.step));
  return { award, step };
}

/** Saltea el paso "descripción" en los premios que no tienen descripción. */
export function skipEmptyDescriptions(awards: { description: string | null }[]): SkipFn {
  return (p) => stepName(p.step) === "description" && !awards[p.award]?.description?.trim();
}
