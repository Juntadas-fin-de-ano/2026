/** Amigo invisible: cada uno elige a quién le regala y deja una pista para que adivine que es de él. */

export const CLUE_MAX = 1000;
export const DESCRIPTION_MAX = 200;

export interface Gift {
  giver_id: string;
  recipient_id: string;
  clue: string;
  /** Qué le regala (opcional). */
  description: string | null;
}

/** Lo que ve cualquiera: quiénes ya eligieron (nunca a quién). */
export interface AmigoStatus {
  done: string[];
  /** Cuántos todavía no tienen quien les regale, y cuántos tienen más de uno (sin decir quiénes). */
  withoutGift: number;
  withSeveral: number;
}

/**
 * El orden de la gala: en cadena, como en el amigo invisible de siempre. Después de descubrir
 * quién le regaló a alguien, le toca adivinar a esa persona; si nadie le regala, sigue el que falte.
 */
export function giftOrder(gifts: Gift[], candidateOrder: string[]): Gift[] {
  const rank = (id: string) => candidateOrder.indexOf(id);
  const left = [...gifts].sort((a, b) => rank(a.recipient_id) - rank(b.recipient_id));
  const out: Gift[] = [];
  let next = left[0];
  while (next) {
    out.push(next);
    left.splice(left.indexOf(next), 1);
    const giver = next.giver_id;
    next = left.find((g) => g.recipient_id === giver) ?? left[0];
  }
  return out;
}

export function statusOf(gifts: Pick<Gift, "giver_id" | "recipient_id">[], candidateIds: string[]): AmigoStatus {
  const count = (id: string) => gifts.filter((g) => g.recipient_id === id).length;
  return {
    done: gifts.map((g) => g.giver_id),
    withoutGift: candidateIds.filter((id) => count(id) === 0).length,
    withSeveral: candidateIds.filter((id) => count(id) > 1).length,
  };
}
