export const STEPS = ["intro", "nominees", "drumroll", "reveal", "why", "chart"] as const;
export type StepName = (typeof STEPS)[number];

export const STEP_LABELS: Record<StepName, string> = {
  intro: "Presentación del premio",
  nominees: "Los nominados",
  drumroll: "Redoble de tambores",
  reveal: "¡El ganador!",
  why: "¿Por qué ganó?",
  chart: "Los números",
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

export function nextPos(pos: ShowPos, awardsCount: number): ShowPos {
  if (isFinal(pos, awardsCount)) return pos;
  if (pos.step < STEPS.length - 1) return { award: pos.award, step: pos.step + 1 };
  return { award: pos.award + 1, step: 0 };
}

export function prevPos(pos: ShowPos, awardsCount: number): ShowPos {
  if (isFinal(pos, awardsCount)) {
    return awardsCount > 0 ? { award: awardsCount - 1, step: STEPS.length - 1 } : pos;
  }
  if (pos.step > 0) return { award: pos.award, step: pos.step - 1 };
  if (pos.award > 0) return { award: pos.award - 1, step: STEPS.length - 1 };
  return pos;
}

export function clampPos(pos: ShowPos, awardsCount: number): ShowPos {
  const award = Math.max(0, Math.min(awardsCount, pos.award));
  const step = award >= awardsCount ? 0 : Math.max(0, Math.min(STEPS.length - 1, pos.step));
  return { award, step };
}
