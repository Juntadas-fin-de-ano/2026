import { getSupabase } from "./supabase";
import type { AllData, Award, Candidate, Settings, Vote } from "./types";

export const DEFAULT_SETTINGS: Settings = {
  id: 1,
  voting_open: true,
  show_award_index: 0,
  show_step: 0,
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
    .select("id,title,description,emoji,sort_order")
    .order("sort_order")
    .order("title");
  if (error) throw error;
  return data ?? [];
}

export async function fetchVotes(): Promise<Vote[]> {
  const { data, error } = await getSupabase()
    .from("votes")
    .select("*")
    .order("created_at");
  if (error) throw error;
  return (data ?? []) as Vote[];
}

export async function fetchSettings(): Promise<Settings> {
  const { data, error } = await getSupabase()
    .from("settings")
    .select("id,voting_open,show_award_index,show_step")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw error;
  return (data as Settings | null) ?? DEFAULT_SETTINGS;
}

export async function fetchAll(): Promise<AllData> {
  const [candidates, awards, votes, settings] = await Promise.all([
    fetchCandidates(),
    fetchAwards(),
    fetchVotes(),
    fetchSettings(),
  ]);
  return { candidates, awards, votes, settings };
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
