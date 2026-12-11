"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Award, Candidate, Finalist } from "@/lib/types";
import { fetchAwards, fetchCandidates, fetchFinalists, fetchSettings, fetchVoters } from "@/lib/data";
import { getSupabase } from "@/lib/supabase";
import { Avatar } from "@/components/shared/Avatar";
import { ErrorScreen, Loading } from "@/components/shared/Screens";
import { Closed, NamePicker, Sent } from "./common";

const DRAFT_KEY = "premios2026-runoff-draft";

interface Draft {
  voterName: string;
  stage: "who" | "ballot";
  /** award_id → candidate_id */
  picks: Record<string, string>;
}

const EMPTY_DRAFT: Draft = { voterName: "", stage: "who", picks: {} };

type Phase = "loading" | "error" | "closed" | "voting" | "sending" | "sent";

interface RunoffAward {
  award: Award;
  finalists: Candidate[];
}

/** Segunda vuelta: cada uno elige entre los finalistas de cada premio. Sin "¿por qué?". */
export function RunoffApp() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [items, setItems] = useState<RunoffAward[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [voters, setVoters] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [settings, awards, c, finalists, done] = await Promise.all([
          fetchSettings(),
          fetchAwards(),
          fetchCandidates(),
          fetchFinalists(),
          fetchVoters(2).catch(() => [] as string[]),
        ]);
        if (cancelled) return;
        setCandidates(c);
        setVoters(done);
        setItems(buildItems(awards, c, finalists));
        try {
          const saved = localStorage.getItem(DRAFT_KEY);
          if (saved) {
            const d = JSON.parse(saved) as Draft;
            const known = c.some((x) => x.name === d.voterName) && !done.includes(d.voterName);
            setDraft(known ? { ...EMPTY_DRAFT, ...d } : EMPTY_DRAFT);
          }
        } catch {}
        setPhase(settings.runoff_open ? "voting" : "closed");
      } catch (e) {
        if (cancelled) return;
        setErrorMsg(e instanceof Error ? e.message : "No pudimos cargar la segunda vuelta.");
        setPhase("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (phase === "voting") localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  }, [draft, phase]);

  const selfId = candidates.find((c) => c.name === draft.voterName)?.id;
  const voterValid = !!selfId && !voters.includes(draft.voterName);
  const missing = items.filter((it) => !draft.picks[it.award.id]).length;

  function go(stage: Draft["stage"]) {
    setDraft((d) => ({ ...d, stage }));
    requestAnimationFrame(() => window.scrollTo({ top: 0 }));
  }

  async function submit() {
    setPhase("sending");
    const name = draft.voterName;
    try {
      const rows = items.map((it) => ({
        award_id: it.award.id,
        candidate_id: draft.picks[it.award.id],
        voter_name: name,
      }));
      const { error } = await getSupabase().from("runoff_votes").insert(rows);
      if (error) {
        if (error.code === "23505") {
          alert(`${name} ya votó en la segunda vuelta. Si fue un error, pedile a la organización que lo borre.`);
          setVoters((v) => (v.includes(name) ? v : [...v, name]));
          setDraft(EMPTY_DRAFT);
          setPhase("voting");
          return;
        }
        if (error.message?.includes("votar a vos mismo")) {
          alert("No te podés votar a vos mismo. 😏");
          setPhase("voting");
          return;
        }
        if (error.message?.includes("está cerrada")) {
          setPhase("closed");
          return;
        }
        throw error;
      }
      localStorage.removeItem(DRAFT_KEY);
      setPhase("sent");
    } catch (e) {
      alert(
        "Uy, no se pudo mandar el desempate. Revisá la conexión y probá de nuevo.\n\n" +
          (e instanceof Error ? e.message : ""),
      );
      setPhase("voting");
    }
  }

  if (phase === "loading") return <Loading />;
  if (phase === "error") return <ErrorScreen message={errorMsg} />;
  if (phase === "closed") return <Closed />;
  if (phase === "sent") return <Sent name={draft.voterName} runoff />;

  return (
    <div className="gala-bg grain flex h-dvh flex-col overflow-hidden">
      <div className="relative flex-1 overflow-y-auto overscroll-contain">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={draft.stage}
            initial={{ opacity: 0, x: draft.stage === "ballot" ? 40 : -40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: draft.stage === "ballot" ? -40 : 40 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="safe-top mx-auto w-full max-w-2xl px-4 pb-8"
          >
            {draft.stage === "who" ? (
              <div className="flex flex-col items-center pt-10 text-center">
                <motion.div
                  initial={{ scale: 0.6, rotate: -12, opacity: 0 }}
                  animate={{ scale: 1, rotate: 0, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 160, damping: 12 }}
                  className="text-7xl drop-shadow-[0_0_30px_rgba(233,196,106,0.5)]"
                >
                  ⚔️
                </motion.div>
                <p className="mt-6 text-xs uppercase tracking-[0.4em] text-muted">Balotaje</p>
                <h1 className="mt-2 font-display text-[clamp(2.75rem,13vw,5rem)] leading-[0.9] italic">
                  <span className="text-gold text-gold-shine">Segunda vuelta</span>
                </h1>
                <div className="rule-gold my-6 w-40" />
                <p className="max-w-sm text-lg leading-snug text-ivory/85">
                  {items.length === 1 ? "Un premio quedó" : `${items.length} premios quedaron`} peleados.
                  <br />
                  <span className="text-muted">Ahora elegís solo entre los que llegaron a la final.</span>
                </p>
                <div className="mt-8 w-full max-w-md text-left">
                  <NamePicker
                    name={draft.voterName}
                    onName={(voterName) => {
                      const meId = candidates.find((c) => c.name === voterName)?.id;
                      setDraft((d) => ({
                        ...d,
                        voterName,
                        picks: Object.fromEntries(Object.entries(d.picks).filter(([, id]) => id !== meId)),
                      }));
                    }}
                    voters={voters}
                    candidates={candidates}
                  />
                </div>
              </div>
            ) : (
              <div className="pt-6">
                <h2 className="text-center font-display text-[clamp(2.25rem,10vw,3.5rem)] italic text-gold">
                  Desempate
                </h2>
                <p className="mb-6 text-center text-muted">
                  {draft.voterName}, elegí uno por premio. Sin vueltas, sin explicaciones.
                </p>
                <div className="space-y-6">
                  {items.map((it) => (
                    <RunoffCard
                      key={it.award.id}
                      item={it}
                      selfId={selfId}
                      picked={draft.picks[it.award.id]}
                      onPick={(id) => setDraft((d) => ({ ...d, picks: { ...d.picks, [it.award.id]: id } }))}
                    />
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <footer className="safe-bottom shrink-0 border-t border-gold/15 bg-ink/85 px-4 pt-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl gap-3">
          {draft.stage === "who" ? (
            <button
              type="button"
              disabled={!voterValid || items.length === 0}
              onClick={() => go("ballot")}
              className="btn-gold min-h-14 flex-1 rounded-full text-lg font-bold"
            >
              {voterValid ? "¡Vamos!" : "Elegí quién sos"}
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={phase === "sending"}
                onClick={() => go("who")}
                className="min-h-14 rounded-full border border-gold/30 px-5 font-semibold text-ivory/80 disabled:opacity-40"
              >
                Atrás
              </button>
              <button
                type="button"
                disabled={phase === "sending" || missing > 0 || !voterValid}
                onClick={submit}
                className="btn-gold min-h-14 flex-1 rounded-full text-lg font-bold"
              >
                {phase === "sending"
                  ? "Mandando…"
                  : missing > 0
                    ? `Te ${missing === 1 ? "falta 1" : `faltan ${missing}`}`
                    : "Enviar desempate ⚔️"}
              </button>
            </>
          )}
        </div>
      </footer>
    </div>
  );
}

function buildItems(awards: Award[], candidates: Candidate[], finalists: Finalist[]): RunoffAward[] {
  return awards
    .map((award) => {
      const ids = new Set(finalists.filter((f) => f.award_id === award.id).map((f) => f.candidate_id));
      return { award, finalists: candidates.filter((c) => ids.has(c.id)) };
    })
    .filter((it) => it.finalists.length > 0);
}

function RunoffCard({
  item,
  selfId,
  picked,
  onPick,
}: {
  item: RunoffAward;
  selfId: string | undefined;
  picked: string | undefined;
  onPick: (id: string) => void;
}) {
  const { award, finalists } = item;
  return (
    <section className="gold-border rounded-3xl p-4">
      <div className="mb-3 flex items-center gap-3">
        <span className="text-4xl">{award.emoji ?? "🏆"}</span>
        <h3 className="font-display text-2xl leading-tight italic text-gold">{award.title}</h3>
      </div>
      <div className={`grid gap-3 ${finalists.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
        {finalists.map((c) => {
          const selected = picked === c.id;
          const isSelf = c.id === selfId;
          return (
            <motion.button
              key={c.id}
              type="button"
              disabled={isSelf}
              whileTap={isSelf ? undefined : { scale: 0.95 }}
              onClick={() => onPick(c.id)}
              aria-pressed={selected}
              className={`relative overflow-hidden rounded-2xl text-left transition-shadow disabled:opacity-35 disabled:grayscale ${
                selected
                  ? "shadow-[0_0_0_3px_var(--color-gold),0_12px_40px_-8px_rgba(233,196,106,0.55)]"
                  : "shadow-[0_0_0_1px_rgba(233,196,106,0.2)]"
              }`}
            >
              <div className="aspect-square">
                <Avatar candidate={c} textClass="text-4xl" className={selected ? "" : "opacity-85"} />
              </div>
              <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-ink via-ink/80 to-transparent px-2.5 pt-6 pb-2">
                <span className={`block truncate font-semibold ${selected ? "text-gold" : "text-ivory"}`}>
                  {c.name}
                </span>
                {isSelf && <span className="block text-xs text-muted">Sos vos 😏</span>}
              </div>
              {selected && (
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  className="btn-gold absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full font-bold"
                >
                  ✓
                </motion.span>
              )}
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}
