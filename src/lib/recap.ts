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

/** Largo máximo de la descripción de una foto (igual que en la base). */
export const CAPTION_MAX = 140;

/** Una pantalla del rewind: una foto o un video de un mes. url = null es un lugar de muestra. */
export interface RecapSlide {
  /** 1..12 */
  month: number;
  url: string | null;
  media_type: RecapPhoto["media_type"];
  caption: string | null;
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
    const items: Pick<RecapSlide, "url" | "media_type" | "caption">[] =
      photos.length > 0 ? photosOf(photos, month) : Array(PLACEHOLDERS).fill({ url: null, media_type: "image", caption: null });
    return items.map(({ url, media_type, caption }, index) => ({ month, url, media_type, caption, index, count: items.length }));
  });
}

export function photosOf(photos: RecapPhoto[], month: number): RecapPhoto[] {
  return photos.filter((p) => p.month === month).sort((a, b) => a.sort_order - b.sort_order);
}
