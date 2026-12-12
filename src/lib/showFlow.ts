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

/** Índice de premio que representa el mapa de la isla. */
export const MAP = -1;

/** Índice del rewind del año (la fuente del medio). Ahí el paso es el número de foto. */
export const RECAP = -2;

/** Desde este paso el premio cuenta como entregado (ya se vio el ganador). */
export const REVEAL_STEP = STEPS.indexOf("reveal");

/**
 * Posición de la gala: award = RECAP (rewind), MAP (mapa), 0..n-1 (un premio, con su paso) o n (final).
 */
export interface ShowPos {
  award: number;
  step: number;
}

export function stepName(step: number): StepName {
  return STEPS[Math.max(0, Math.min(STEPS.length - 1, step))];
}

export function isMap(pos: ShowPos): boolean {
  return pos.award === MAP;
}

export function isRecap(pos: ShowPos): boolean {
  return pos.award === RECAP;
}

export function isFinal(pos: ShowPos, awardsCount: number): boolean {
  return pos.award >= awardsCount;
}

/** Pasos que se saltean (por ejemplo, la descripción de un premio que no tiene). */
export type SkipFn = (pos: ShowPos) => boolean;

const MAP_POS: ShowPos = { award: MAP, step: 0 };

function rawNext(pos: ShowPos, awardsCount: number, recapCount: number): ShowPos {
  if (isRecap(pos)) return pos.step < recapCount - 1 ? { award: RECAP, step: pos.step + 1 } : MAP_POS;
  if (isMap(pos) || isFinal(pos, awardsCount)) return pos;
  if (pos.step < STEPS.length - 1) return { award: pos.award, step: pos.step + 1 };
  return MAP_POS; // terminado el premio, se vuelve a la isla
}

function rawPrev(pos: ShowPos, awardsCount: number): ShowPos {
  if (isMap(pos)) return pos;
  if (isFinal(pos, awardsCount)) return MAP_POS;
  if (pos.step > 0) return { award: pos.award, step: pos.step - 1 };
  return MAP_POS;
}

export function nextPos(pos: ShowPos, awardsCount: number, recapCount: number, skip?: SkipFn): ShowPos {
  let p = rawNext(pos, awardsCount, recapCount);
  while (skip && !isMap(p) && !isFinal(p, awardsCount) && skip(p)) p = rawNext(p, awardsCount, recapCount);
  return p;
}

export function prevPos(pos: ShowPos, awardsCount: number, skip?: SkipFn): ShowPos {
  let p = rawPrev(pos, awardsCount);
  while (skip && !isMap(p) && skip(p)) p = rawPrev(p, awardsCount);
  return p;
}

export function clampPos(pos: ShowPos, awardsCount: number, recapCount: number): ShowPos {
  if (isRecap(pos)) return { award: RECAP, step: Math.max(0, Math.min(recapCount - 1, pos.step)) };
  const award = Math.max(MAP, Math.min(awardsCount, Math.floor(pos.award)));
  const step = award < 0 || award >= awardsCount ? 0 : Math.max(0, Math.min(STEPS.length - 1, pos.step));
  return { award, step };
}

/** Saltea el paso "descripción" en los premios que no tienen descripción. */
export function skipEmptyDescriptions(awards: { description: string | null }[]): SkipFn {
  return (p) => p.award >= 0 && stepName(p.step) === "description" && !awards[p.award]?.description?.trim();
}
