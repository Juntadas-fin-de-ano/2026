import type { RecapPhoto } from "./types";

export const MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

/** Una pantalla del rewind: una foto de un mes. url = null es un lugar de muestra. */
export interface RecapSlide {
  /** 1..12 */
  month: number;
  url: string | null;
  /** Posición dentro del mes (desde 0) y cuántas tiene ese mes. */
  index: number;
  count: number;
}

const PLACEHOLDERS = 3;

/**
 * Las pantallas en orden. Los meses sin fotos se saltean; si todavía no hay ninguna
 * foto cargada, devuelve los 12 meses con lugares de muestra.
 */
export function buildRecap(photos: RecapPhoto[]): RecapSlide[] {
  return MONTHS.flatMap((_, i) => {
    const month = i + 1;
    const urls: (string | null)[] =
      photos.length > 0 ? photosOf(photos, month).map((p) => p.url) : Array<null>(PLACEHOLDERS).fill(null);
    return urls.map((url, index) => ({ month, url, index, count: urls.length }));
  });
}

export function photosOf(photos: RecapPhoto[], month: number): RecapPhoto[] {
  return photos.filter((p) => p.month === month).sort((a, b) => a.sort_order - b.sort_order);
}
