"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Award, Candidate, Finalist, Nomination, RunoffNominee, RunoffOption } from "@/lib/types";
import {
  fetchAwards,
  fetchCandidates,
  fetchFinalists,
  fetchNominations,
  fetchRunoffNominees,
  fetchRunoffOptions,
  fetchSettings,
  fetchVoters,
} from "@/lib/data";
import { prettyHost } from "@/lib/media";
import { getSupabase } from "@/lib/supabase";
import { Avatar } from "@/components/shared/Avatar";
import { ErrorScreen, Loading } from "@/components/shared/Screens";
import { nominationsOf } from "@/lib/results";
import { Closed, NamePicker, Sent } from "./common";
import { NomineePicker } from "./NomineePicker";

const DRAFT_KEY = "premios2026-runoff-draft-v2";

interface Draft {
  voterName: string;
  stage: "who" | "ballot";
  picks: Record<string, Pick>;
}

interface Pick {
  candidateId: string;
  /** La frase/video elegida; null si el finalista no tenía ninguna. */
  voteId: string | null;
  /** El video o sticker elegido, en los premios con nominados. */
  nominationId?: string;
}

const EMPTY_DRAFT: Draft = { voterName: "", stage: "who", picks: {} };

type Phase = "loading" | "error" | "closed" | "voting" | "sending" | "sent";

interface RunoffAward {
  award: Award;
  finalists: { candidate: Candidate; options: RunoffOption[] }[];
  /** Solo en los premios con nominados (ahí finalists está vacío). */
  nominees: Nomination[];
}

/**
 * Segunda vuelta: por cada premio se elige una frase o video (de la primera vuelta) de
 * alguno de los finalistas; cuenta como voto para ese finalista.
 */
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
        const [settings, awards, c, finalists, options, noms, runoffNoms, done] = await Promise.all([
          fetchSettings(),
          fetchAwards(),
          fetchCandidates(),
          fetchFinalists(),
          fetchRunoffOptions(),
          fetchNominations(),
          fetchRunoffNominees(),
          fetchVoters(2).catch(() => [] as string[]),
        ]);
        if (cancelled) return;
        setCandidates(c);
        setVoters(done);
        const built = buildItems(awards, c, finalists, options, noms, runoffNoms);
        setItems(built);
        try {
          const saved = localStorage.getItem(DRAFT_KEY);
          if (saved) {
            const d = JSON.parse(saved) as Draft;
            const known = c.some((x) => x.name === d.voterName) && !done.includes(d.voterName);
            setDraft(known ? { ...EMPTY_DRAFT, ...d, picks: validPicks(d.picks ?? {}, built) } : EMPTY_DRAFT);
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
        candidate_id: draft.picks[it.award.id].candidateId,
        vote_id: draft.picks[it.award.id].voteId,
        nomination_id: draft.picks[it.award.id].nominationId ?? null,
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
        if (error.message?.includes("no corresponde") || error.message?.includes("no está en la segunda vuelta")) {
          alert("Algo de lo que elegiste ya no está disponible. Recargá la página y elegí de nuevo.");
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
                  <span className="text-muted">
                    Ahora elegís solo entre los finalistas. Donde hay frases o videos, elegís el mejor y suma para su
                    candidato.
                  </span>
                </p>
                <div className="mt-8 w-full max-w-md text-left">
                  <NamePicker
                    name={draft.voterName}
                    onName={(voterName) => {
                      const meId = candidates.find((c) => c.name === voterName)?.id;
                      setDraft((d) => ({
                        ...d,
                        voterName,
                        picks: Object.fromEntries(Object.entries(d.picks).filter(([, p]) => p.nominationId || p.candidateId !== meId)),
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
                  {draft.voterName}, elegí uno por premio. Si hay frases o videos, el que elijas suma para su candidato.
                </p>
                <div className="space-y-6">
                  {items.map((it) =>
                    it.award.nominated ? (
                      <section key={it.award.id} className="gold-border rounded-3xl p-4">
                        <div className="mb-4 flex items-center gap-3">
                          <span className="text-4xl">{it.award.emoji ?? "🏆"}</span>
                          <h3 className="font-display text-2xl leading-tight italic text-gold">{it.award.title}</h3>
                        </div>
                        <NomineePicker
                          nominations={it.nominees}
                          candidates={candidates}
                          selectedId={draft.picks[it.award.id]?.nominationId}
                          onPick={(n) =>
                            setDraft((d) => ({
                              ...d,
                              picks: {
                                ...d.picks,
                                [it.award.id]: { candidateId: n.candidate_id, voteId: null, nominationId: n.id },
                              },
                            }))
                          }
                        />
                      </section>
                    ) : (
                    <RunoffCard
                      key={it.award.id}
                      item={it}
                      selfId={selfId}
                      picked={draft.picks[it.award.id]}
                      onPick={(p) => setDraft((d) => ({ ...d, picks: { ...d.picks, [it.award.id]: p } }))}
                    />
                    ),
                  )}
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

function buildItems(
  awards: Award[],
  candidates: Candidate[],
  finalists: Finalist[],
  options: RunoffOption[],
  nominations: Nomination[],
  runoffNominees: RunoffNominee[],
): RunoffAward[] {
  const inRunoff = new Set(runoffNominees.map((r) => r.nomination_id));
  return awards
    .map((award) => {
      const ids = new Set(finalists.filter((f) => f.award_id === award.id).map((f) => f.candidate_id));
      return {
        award,
        finalists: candidates
          .filter((c) => ids.has(c.id))
          .map((candidate) => ({
            candidate,
            options: options.filter((o) => o.award_id === award.id && o.candidate_id === candidate.id),
          })),
        nominees: nominationsOf(award.id, nominations).filter((n) => inRunoff.has(n.id)),
      };
    })
    .filter((it) => it.finalists.length > 0 || it.nominees.length > 0);
}

/** Saca del borrador lo que ya no está en la boleta (por ejemplo, si se rearmó la segunda vuelta). */
function validPicks(picks: Record<string, Pick>, items: RunoffAward[]): Record<string, Pick> {
  return Object.fromEntries(
    items.flatMap((it) => {
      const p = picks[it.award.id];
      if (!p) return [];
      const f = it.finalists.find((x) => x.candidate.id === p.candidateId);
      const ok = it.award.nominated
        ? it.nominees.some((n) => n.id === p.nominationId)
        : !!f && (p.voteId ? f.options.some((o) => o.id === p.voteId) : f.options.length === 0);
      return ok ? [[it.award.id, p]] : [];
    }),
  );
}

function RunoffCard({
  item,
  selfId,
  picked,
  onPick,
}: {
  item: RunoffAward;
  selfId: string | undefined;
  picked: Pick | undefined;
  onPick: (p: Pick) => void;
}) {
  const { award, finalists } = item;
  return (
    <section className="gold-border rounded-3xl p-4">
      <div className="mb-4 flex items-center gap-3">
        <span className="text-4xl">{award.emoji ?? "🏆"}</span>
        <h3 className="font-display text-2xl leading-tight italic text-gold">{award.title}</h3>
      </div>
      <div className="space-y-5">
        {finalists.map(({ candidate: c, options }) => {
          const isSelf = c.id === selfId;
          return (
            <div key={c.id} className={isSelf ? "opacity-40 grayscale" : ""}>
              <div className="mb-2 flex items-center gap-2">
                <span className="h-9 w-9 shrink-0 overflow-hidden rounded-full">
                  <Avatar candidate={c} textClass="text-xs" />
                </span>
                <span className="font-semibold">{c.name}</span>
                {isSelf && <span className="text-xs text-muted">· Sos vos 😏</span>}
              </div>
              <div className="space-y-2">
                {options.length === 0 ? (
                  <OptionCard
                    selected={picked?.candidateId === c.id && picked.voteId === null}
                    disabled={isSelf}
                    onSelect={() => onPick({ candidateId: c.id, voteId: null })}
                  >
                    <p className="text-ivory/70">
                      {award.reason_mode === "none" ? (
                        <>
                          Votar a <b>{c.name}</b>
                        </>
                      ) : (
                        <>
                          Nadie mandó {award.reason_mode === "text" ? "frase" : award.reason_mode === "video" ? "video" : "frase ni video"}.
                          Votar a <b>{c.name}</b> igual.
                        </>
                      )}
                    </p>
                  </OptionCard>
                ) : (
                  options.map((o) => (
                    <OptionCard
                      key={o.id}
                      selected={picked?.voteId === o.id}
                      disabled={isSelf}
                      onSelect={() => onPick({ candidateId: c.id, voteId: o.id })}
                    >
                      <OptionContent option={o} />
                    </OptionCard>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function OptionCard({
  selected,
  disabled,
  onSelect,
  children,
}: {
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-pressed={selected}
      aria-disabled={disabled}
      onClick={() => !disabled && onSelect()}
      onKeyDown={(e) => !disabled && (e.key === "Enter" || e.key === " ") && onSelect()}
      className={`relative rounded-2xl p-3 pr-12 transition-shadow ${
        disabled ? "pointer-events-none" : "cursor-pointer"
      } ${
        selected
          ? "bg-gold/10 shadow-[0_0_0_3px_var(--color-gold)]"
          : "bg-ink/60 shadow-[0_0_0_1px_rgba(233,196,106,0.2)]"
      }`}
    >
      {children}
      <span
        className={`absolute top-3 right-3 flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${
          selected ? "btn-gold" : "border border-gold/30"
        }`}
      >
        {selected ? "✓" : ""}
      </span>
    </div>
  );
}

function OptionContent({ option: o }: { option: RunoffOption }) {
  if (o.content_type === "text") {
    return <p className="font-display text-xl leading-snug italic">“{o.text}”</p>;
  }
  if (o.content_type === "video" && o.media_url) {
    return (
      <video
        src={o.media_url}
        controls
        playsInline
        preload="metadata"
        onClick={(e) => e.stopPropagation()}
        className="max-h-64 w-full rounded-xl bg-black"
      />
    );
  }
  if (o.content_type === "image" && o.media_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={o.media_url} alt="" className="max-h-64 w-full rounded-xl object-contain" />;
  }
  if (o.media_url) {
    return (
      <a
        href={o.media_url}
        target="_blank"
        rel="noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="text-gold underline"
      >
        🔗 {prettyHost(o.media_url)}
      </a>
    );
  }
  return null;
}
