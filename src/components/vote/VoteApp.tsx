"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import confetti from "canvas-confetti";
import type { Award, Candidate } from "@/lib/types";
import { fetchAwards, fetchCandidates, fetchSettings } from "@/lib/data";
import { getSupabase } from "@/lib/supabase";
import { Avatar } from "@/components/shared/Avatar";
import { ErrorScreen, Loading } from "@/components/shared/Screens";
import { EMPTY_REASON, ReasonPicker, reasonIcon, reasonToRow, type Reason } from "./ReasonPicker";

const DRAFT_KEY = "premios2026-draft";
const VOTED_KEY = "premios2026-voted";

interface Pick {
  candidateId: string;
  reason: Reason;
}

interface Draft {
  voterName: string;
  /** -1 = bienvenida, 0..n-1 = premio, n = resumen */
  stage: number;
  picks: Record<string, Pick>;
}

const EMPTY_DRAFT: Draft = { voterName: "", stage: -1, picks: {} };

type Phase = "loading" | "error" | "closed" | "voting" | "sending" | "sent";

export function VoteApp() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [awards, setAwards] = useState<Award[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [votedAt, setVotedAt] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dir, setDir] = useState(1);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [settings, a, c] = await Promise.all([fetchSettings(), fetchAwards(), fetchCandidates()]);
        if (cancelled) return;
        setAwards(a);
        setCandidates(c);
        setVotedAt(localStorage.getItem(VOTED_KEY));
        try {
          const saved = localStorage.getItem(DRAFT_KEY);
          if (saved) {
            const d = JSON.parse(saved) as Draft;
            const known = c.some((x) => x.name === d.voterName);
            setDraft({
              ...EMPTY_DRAFT,
              ...d,
              voterName: known ? d.voterName : "",
              stage: known ? Math.min(d.stage ?? -1, a.length) : -1,
            });
          }
        } catch {}
        setPhase(settings.voting_open ? "voting" : "closed");
      } catch (e) {
        if (cancelled) return;
        setErrorMsg(e instanceof Error ? e.message : "No pudimos cargar los premios.");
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

  const goTo = useCallback((stage: number) => {
    setDraft((d) => {
      setDir(stage >= d.stage ? 1 : -1);
      return { ...d, stage };
    });
    requestAnimationFrame(() => window.scrollTo({ top: 0 }));
  }, []);

  async function submit() {
    setPhase("sending");
    try {
      const settings = await fetchSettings();
      if (!settings.voting_open) {
        setPhase("closed");
        return;
      }
      const name = draft.voterName.trim() || null;
      const rows = awards
        .filter((a) => draft.picks[a.id])
        .map((a) => ({
          award_id: a.id,
          candidate_id: draft.picks[a.id].candidateId,
          voter_name: name,
          ...reasonToRow(draft.picks[a.id].reason),
        }));
      const { error } = await getSupabase().from("votes").insert(rows);
      if (error) throw error;
      localStorage.setItem(VOTED_KEY, new Date().toISOString());
      localStorage.removeItem(DRAFT_KEY);
      setPhase("sent");
    } catch (e) {
      alert(
        "Uy, no se pudieron mandar los votos. Revisá la conexión y probá de nuevo.\n\n" +
          (e instanceof Error ? e.message : ""),
      );
      setPhase("voting");
    }
  }

  if (phase === "loading") return <Loading />;
  if (phase === "error") return <ErrorScreen message={errorMsg} />;
  if (phase === "closed") return <Closed />;
  if (phase === "sent") return <Sent name={draft.voterName} />;

  const { stage } = draft;
  // El nombre tiene que ser uno de los candidatos (un borrador viejo con texto libre no vale).
  const voterValid = candidates.some((c) => c.name === draft.voterName);
  const award = stage >= 0 && stage < awards.length ? awards[stage] : null;
  const pick = award ? draft.picks[award.id] : undefined;

  const setPick = (awardId: string, p: Pick) =>
    setDraft((d) => ({ ...d, picks: { ...d.picks, [awardId]: p } }));

  return (
    <div className="gala-bg grain flex h-dvh flex-col overflow-hidden">
      {stage >= 0 && (
        <Header
          current={Math.min(stage, awards.length)}
          total={awards.length}
          isSummary={stage >= awards.length}
        />
      )}

      <div className="relative flex-1 overflow-y-auto overscroll-contain" id="scroller">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div
            key={stage}
            custom={dir}
            initial={{ opacity: 0, x: dir * 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -40 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="mx-auto w-full max-w-2xl px-4 pb-8"
          >
            {stage < 0 && (
              <Welcome
                name={draft.voterName}
                onName={(voterName) => setDraft((d) => ({ ...d, voterName }))}
                votedAt={votedAt}
                awardsCount={awards.length}
                candidates={candidates}
              />
            )}
            {award && (
              <AwardStep
                award={award}
                candidates={candidates}
                pick={pick}
                onPick={(candidateId) =>
                  setPick(award.id, { candidateId, reason: pick?.reason ?? EMPTY_REASON })
                }
                onReason={(reason) => pick && setPick(award.id, { ...pick, reason })}
                onUploadingChange={setUploading}
              />
            )}
            {stage >= awards.length && (
              <Summary
                awards={awards}
                candidates={candidates}
                picks={draft.picks}
                voterName={draft.voterName}
                onEdit={goTo}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <footer className="safe-bottom shrink-0 border-t border-gold/15 bg-ink/85 px-4 pt-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl gap-3">
          {stage >= 0 && (
            <button
              type="button"
              disabled={uploading || phase === "sending"}
              onClick={() => goTo(stage - 1)}
              className="min-h-14 rounded-full border border-gold/30 px-5 font-semibold text-ivory/80 disabled:opacity-40"
            >
              Atrás
            </button>
          )}
          {stage < 0 && (
            <button
              type="button"
              disabled={awards.length === 0 || !voterValid}
              onClick={() => goTo(0)}
              className="btn-gold min-h-14 flex-1 rounded-full text-lg font-bold"
            >
              {!voterValid
                ? "Elegí quién sos"
                : Object.keys(draft.picks).length > 0
                  ? "Seguir votando"
                  : "¡Arrancar!"}
            </button>
          )}
          {award && (
            <button
              type="button"
              disabled={!pick || uploading}
              onClick={() => goTo(stage + 1)}
              className="btn-gold min-h-14 flex-1 rounded-full text-lg font-bold"
            >
              {uploading ? "Subiendo…" : !pick ? "Elegí a alguien" : stage === awards.length - 1 ? "Ver resumen" : "Siguiente"}
            </button>
          )}
          {stage >= awards.length && (
            <button
              type="button"
              disabled={phase === "sending" || Object.keys(draft.picks).length === 0}
              onClick={submit}
              className="btn-gold min-h-14 flex-1 rounded-full text-lg font-bold"
            >
              {phase === "sending" ? "Mandando…" : "Enviar votos 🏆"}
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

function Header({ current, total, isSummary }: { current: number; total: number; isSummary: boolean }) {
  const pct = total ? ((isSummary ? total : current + 1) / total) * 100 : 0;
  return (
    <header className="safe-top shrink-0 px-4 pb-3">
      <div className="mx-auto max-w-2xl">
        <div className="mb-2 flex items-center justify-between text-xs uppercase tracking-[0.25em] text-muted">
          <span className="font-display normal-case tracking-normal text-base italic text-gold">Los Premios</span>
          <span>{isSummary ? "Resumen" : `Premio ${current + 1} de ${total}`}</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-smoke">
          <motion.div
            className="h-full rounded-full btn-gold"
            initial={false}
            animate={{ width: `${pct}%` }}
            transition={{ type: "spring", stiffness: 120, damping: 20 }}
          />
        </div>
      </div>
    </header>
  );
}

function Welcome({
  name,
  onName,
  votedAt,
  awardsCount,
  candidates,
}: {
  name: string;
  onName: (s: string) => void;
  votedAt: string | null;
  awardsCount: number;
  candidates: Candidate[];
}) {
  return (
    <div className="safe-top flex min-h-full flex-col items-center pt-10 text-center">
      <motion.div
        initial={{ scale: 0.6, rotate: -12, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 160, damping: 12 }}
        className="text-7xl drop-shadow-[0_0_30px_rgba(233,196,106,0.5)]"
      >
        🏆
      </motion.div>
      <p className="mt-6 text-xs uppercase tracking-[0.4em] text-muted">Edición 2026</p>
      <h1 className="mt-2 font-display text-[clamp(3rem,15vw,5.5rem)] leading-[0.9] italic">
        <span className="text-gold text-gold-shine">Los Premios</span>
      </h1>
      <div className="rule-gold my-6 w-40" />
      <p className="max-w-sm text-lg leading-snug text-ivory/85">
        {awardsCount} premios. Un solo grupo de amigos. Cero objetividad.
        <br />
        <span className="text-muted">Votá con el corazón (y con rencor).</span>
      </p>

      {votedAt && (
        <div className="mt-6 w-full max-w-sm rounded-2xl border border-gold/30 bg-wine/25 p-4 text-left text-sm">
          <b className="text-gold">👀 Ojo:</b> desde este celu ya se votó el{" "}
          {new Date(votedAt).toLocaleDateString("es-AR", { day: "numeric", month: "long" })}. Si
          votás de nuevo, se suma otra vez. No seas tramposo… o sí, pero que no se note.
        </div>
      )}

      <div className="mt-8 w-full max-w-md text-left">
        <span className="mb-3 block text-center font-display text-2xl italic text-gold">¿Quién sos?</span>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {candidates.map((c) => {
            const selected = c.name === name;
            return (
              <motion.button
                key={c.id}
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => onName(c.name)}
                aria-pressed={selected}
                className={`flex min-h-14 items-center gap-2 rounded-2xl p-2 text-left transition ${
                  selected
                    ? "bg-gold/15 shadow-[0_0_0_2px_var(--color-gold)]"
                    : "bg-ink/60 shadow-[0_0_0_1px_rgba(233,196,106,0.25)]"
                }`}
              >
                <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full">
                  <Avatar candidate={c} textClass="text-sm" />
                </span>
                <span className={`truncate font-semibold ${selected ? "text-gold" : "text-ivory/85"}`}>
                  {c.name}
                </span>
              </motion.button>
            );
          })}
        </div>
        <p className="mt-3 text-center text-xs text-muted">Tu voto queda firmado. Nada de esconderse.</p>
      </div>
    </div>
  );
}

function AwardStep({
  award,
  candidates,
  pick,
  onPick,
  onReason,
  onUploadingChange,
}: {
  award: Award;
  candidates: Candidate[];
  pick: Pick | undefined;
  onPick: (id: string) => void;
  onReason: (r: Reason) => void;
  onUploadingChange: (b: boolean) => void;
}) {
  const reasonRef = useRef<HTMLDivElement>(null);
  const hadPick = useRef(!!pick);

  useEffect(() => {
    if (pick && !hadPick.current) {
      hadPick.current = true;
      setTimeout(() => reasonRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
    }
  }, [pick]);

  return (
    <div className="pt-4">
      <div className="mb-5 text-center">
        <div className="text-5xl">{award.emoji ?? "🏆"}</div>
        <h2 className="mt-2 font-display text-[clamp(2rem,9vw,3.25rem)] leading-[1.02] italic text-gold">
          {award.title}
        </h2>
        {award.description && <p className="mx-auto mt-2 max-w-md text-ivory/70">{award.description}</p>}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {candidates.map((c) => {
          const selected = pick?.candidateId === c.id;
          return (
            <motion.button
              key={c.id}
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => onPick(c.id)}
              aria-pressed={selected}
              className={`relative overflow-hidden rounded-3xl text-left transition-shadow ${
                selected
                  ? "shadow-[0_0_0_3px_var(--color-gold),0_12px_40px_-8px_rgba(233,196,106,0.55)]"
                  : "shadow-[0_0_0_1px_rgba(233,196,106,0.2)]"
              }`}
            >
              <div className="aspect-square">
                <Avatar candidate={c} textClass="text-5xl" className={selected ? "" : "opacity-85"} />
              </div>
              <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-ink via-ink/80 to-transparent px-3 pt-8 pb-3">
                <span className={`block truncate font-semibold ${selected ? "text-gold" : "text-ivory"}`}>
                  {c.name}
                </span>
              </div>
              <AnimatePresence>
                {selected && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    className="btn-gold absolute top-2 right-2 flex h-9 w-9 items-center justify-center rounded-full text-lg font-bold"
                  >
                    ✓
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          );
        })}
      </div>

      {pick && (
        <motion.div
          ref={reasonRef}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-6 scroll-mt-4"
        >
          <ReasonPicker
            awardId={award.id}
            value={pick.reason}
            onChange={onReason}
            onUploadingChange={onUploadingChange}
          />
        </motion.div>
      )}
    </div>
  );
}

function Summary({
  awards,
  candidates,
  picks,
  voterName,
  onEdit,
}: {
  awards: Award[];
  candidates: Candidate[];
  picks: Record<string, Pick>;
  voterName: string;
  onEdit: (stage: number) => void;
}) {
  const byId = new Map(candidates.map((c) => [c.id, c]));
  return (
    <div className="pt-4">
      <h2 className="text-center font-display text-[clamp(2.25rem,10vw,3.5rem)] italic text-gold">
        Tu boleta
      </h2>
      <p className="mb-5 text-center text-muted">
        {voterName.trim() ? `${voterName.trim()}, revisá` : "Revisá"} antes de mandar. Tocá un premio
        para cambiarlo.
      </p>
      <ul className="space-y-2.5">
        {awards.map((a, i) => {
          const p = picks[a.id];
          const c = p ? byId.get(p.candidateId) : undefined;
          return (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => onEdit(i)}
                className="gold-border flex min-h-16 w-full items-center gap-3 rounded-2xl p-2.5 text-left active:scale-[0.98]"
              >
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl">
                  {c ? <Avatar candidate={c} textClass="text-lg" /> : <div className="flex h-full items-center justify-center bg-smoke text-2xl">{a.emoji}</div>}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs text-muted">
                    {a.emoji} {a.title}
                  </div>
                  <div className={`truncate font-semibold ${c ? "text-ivory" : "text-red-300"}`}>
                    {c ? c.name : "Sin votar"}
                  </div>
                </div>
                {p && <span className="text-xl" aria-hidden>{reasonIcon(p.reason)}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Closed() {
  return (
    <main className="gala-bg grain flex min-h-dvh flex-col items-center justify-center p-8 text-center">
      <div className="text-7xl">🔒</div>
      <h1 className="mt-6 font-display text-[clamp(2.5rem,12vw,4.5rem)] leading-none italic text-gold">
        La votación está cerrada
      </h1>
      <div className="rule-gold my-6 w-40" />
      <p className="max-w-sm text-lg text-ivory/80">
        Las urnas ya se fueron a la escribanía. Ahora queda esperar la gala y hacerse el sorprendido.
      </p>
    </main>
  );
}

function Sent({ name }: { name: string }) {
  useEffect(() => {
    const colors = ["#e9c46a", "#fbe7a8", "#a8792a", "#f6eedb"];
    confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 }, colors });
    const t = setTimeout(() => confetti({ particleCount: 80, spread: 120, origin: { y: 0.4 }, colors }), 400);
    return () => clearTimeout(t);
  }, []);
  return (
    <main className="gala-bg grain flex min-h-dvh flex-col items-center justify-center p-8 text-center">
      <motion.div
        initial={{ scale: 0, rotate: -30 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 180, damping: 10 }}
        className="text-8xl"
      >
        🗳️
      </motion.div>
      <h1 className="mt-6 font-display text-[clamp(2.75rem,13vw,5rem)] leading-none italic text-gold">
        ¡Votos adentro!
      </h1>
      <div className="rule-gold my-6 w-40" />
      <p className="max-w-sm text-lg text-ivory/85">
        {name.trim() ? `Gracias, ${name.trim()}. ` : "Gracias. "}
        Tu voto es secreto (más o menos). Nos vemos en la gala. 🥂
      </p>
    </main>
  );
}
