export type ContentType = "text" | "image" | "video" | "link" | "none";

export interface Candidate {
  id: string;
  name: string;
  photo_url: string | null;
  sort_order: number;
}

/** Qué se pide además del voto: nada ("porque sí"), frase, video, o frase o video. */
export type ReasonMode = "none" | "text" | "video" | "text_video";

export const REASON_MODE_LABELS: Record<ReasonMode, string> = {
  none: "Solo voto (porque sí)",
  text: "Frase",
  video: "Video",
  text_video: "Frase o video",
};

export interface Award {
  id: string;
  title: string;
  description: string | null;
  emoji: string | null;
  sort_order: number;
  reason_mode: ReasonMode;
  /** Se vota entre videos/stickers cargados por el admin (nominations); reason_mode no se usa. */
  nominated: boolean;
}

/** Qué se le pide al votante además del voto. En los premios con nominados, nada. */
export function askMode(a: Award): ReasonMode {
  return a.nominated ? "none" : a.reason_mode;
}

/** Un video o sticker nominado, y de quién es. */
export interface Nomination {
  id: string;
  award_id: string;
  candidate_id: string;
  media_type: "image" | "video";
  media_url: string;
  sort_order: number;
  created_at: string;
}

/** Finalista de la segunda vuelta en un premio con nominados. */
export interface RunoffNominee {
  award_id: string;
  nomination_id: string;
}

export interface Vote {
  id: string;
  award_id: string;
  candidate_id: string;
  /** Solo en los premios con nominados. */
  nomination_id: string | null;
  voter_name: string | null;
  content_type: ContentType;
  text: string | null;
  media_url: string | null;
  featured: boolean;
  created_at: string;
  /** Copia en texto del premio y del votado, la completa un trigger en la base. */
  award_title?: string | null;
  candidate_name?: string | null;
}

export interface Settings {
  id: number;
  voting_open: boolean;
  /** Segunda vuelta abierta: la página de votación pasa a modo balotaje. */
  runoff_open: boolean;
  /** -2 = el rewind del año; -1 = el mapa de la isla; 0..n-1 = premio; n = pantalla final. */
  show_award_index: number;
  show_step: number;
  /** Premios ya entregados en la gala (se ven con el ganador en el mapa). */
  show_done: string[];
  /** Empates definidos a mano en la gala: id del premio -> id del candidato elegido. */
  tiebreaks: Record<string, string>;
}

/** Una foto o un video del rewind del año. */
export interface RecapPhoto {
  id: string;
  /** 1..12 */
  month: number;
  media_type: "image" | "video";
  url: string;
  /** Texto que se ve debajo de la foto (opcional). */
  caption: string | null;
  sort_order: number;
}

export interface Finalist {
  award_id: string;
  candidate_id: string;
}

export interface RunoffVote {
  id: string;
  award_id: string;
  candidate_id: string;
  voter_name: string;
  /** La frase o video de la primera vuelta que eligió (null si el finalista no tenía). */
  vote_id: string | null;
  /** Solo en los premios con nominados. */
  nomination_id: string | null;
  created_at: string;
}

/** Una frase o video de la primera vuelta que se puede elegir en la segunda (sin quién la mandó). */
export interface RunoffOption {
  id: string;
  award_id: string;
  candidate_id: string;
  content_type: ContentType;
  text: string | null;
  media_url: string | null;
}

export interface AllData {
  candidates: Candidate[];
  awards: Award[];
  votes: Vote[];
  settings: Settings;
  /** Vacío si no hubo segunda vuelta. */
  finalists: Finalist[];
  runoffVotes: RunoffVote[];
  recapPhotos: RecapPhoto[];
  nominations: Nomination[];
  runoffNominees: RunoffNominee[];
}
