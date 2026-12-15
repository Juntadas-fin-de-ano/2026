import { getSupabase } from "./supabase";
import type { AllData, Award, Candidate, Finalist, Nomination, RunoffNominee, RunoffOption, Settings } from "./types";

export const DEFAULT_SETTINGS: Settings = {
  id: 1,
  voting_open: true,
  runoff_open: false,
  show_award_index: -1,
  show_step: 0,
  show_done: [],
  tiebreaks: {},
};

export async function fetchCandidates(): Promise<Candidate[]> {
  const { data, error } = await getSupabase()
    .from("candidates")
    .select("id,name,photo_url,sort_order")
    .order("sort_order")
    .order("name");
  if (error) throw error;
  return data ?? [];
}

export async function fetchAwards(): Promise<Award[]> {
  const { data, error } = await getSupabase()
    .from("awards")
    .select("id,title,description,emoji,sort_order,reason_mode,nominated")
    .order("sort_order")
    .order("title");
  if (error) throw error;
  return data ?? [];
}

export async function fetchSettings(): Promise<Settings> {
  const { data, error } = await getSupabase()
    .from("settings")
    .select("id,voting_open,runoff_open,show_award_index,show_step,show_done,tiebreaks")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw error;
  return (data as Settings | null) ?? DEFAULT_SETTINGS;
}

/** Todos los datos con votos, vía API con ADMIN_KEY (la anon key no puede leer votos). */
export async function fetchAllAdmin(adminKey: string): Promise<AllData> {
  const res = await fetch("/api/admin/data", {
    headers: { "x-admin-key": adminKey },
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Error ${res.status}`);
  return json as AllData;
}

/** Videos y stickers nominados, de todos los premios. */
export async function fetchNominations(): Promise<Nomination[]> {
  const { data, error } = await getSupabase()
    .from("nominations")
    .select("id,award_id,candidate_id,media_type,media_url,sort_order,created_at");
  if (error) throw error;
  return (data ?? []) as Nomination[];
}

/** Nominados que pasaron a la segunda vuelta (vacío si no hay). */
export async function fetchRunoffNominees(): Promise<RunoffNominee[]> {
  const { data, error } = await getSupabase().from("runoff_nominees").select("award_id,nomination_id");
  if (error) throw error;
  return data ?? [];
}

/** Finalistas de la segunda vuelta (vacío si no hay). */
export async function fetchFinalists(): Promise<Finalist[]> {
  const { data, error } = await getSupabase().from("runoff_finalists").select("award_id,candidate_id");
  if (error) throw error;
  return data ?? [];
}

/** Frases y videos de la primera vuelta de los finalistas (anónimos). */
export async function fetchRunoffOptions(): Promise<RunoffOption[]> {
  const res = await fetch("/api/runoff-options", { cache: "no-store" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Error ${res.status}`);
  return (json.options ?? []) as RunoffOption[];
}

/** Nombres de quienes ya votaron (round 2 = segunda vuelta). */
export async function fetchVoters(round: 1 | 2 = 1): Promise<string[]> {
  const res = await fetch(round === 2 ? "/api/voters?round=2" : "/api/voters", { cache: "no-store" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Error ${res.status}`);
  return (json.voters ?? []) as string[];
}

/** Escucha cambios de la fila de settings. Devuelve la función para desuscribirse. */
export function subscribeSettings(onChange: (s: Settings) => void): () => void {
  const sb = getSupabase();
  const channel = sb
    .channel(`settings-${Math.random().toString(36).slice(2)}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "settings" },
      (payload) => {
        if (payload.new && "id" in payload.new) onChange(payload.new as Settings);
      },
    )
    .subscribe();
  return () => {
    sb.removeChannel(channel);
  };
}
