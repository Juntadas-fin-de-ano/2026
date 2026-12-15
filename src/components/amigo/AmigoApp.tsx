"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import confetti from "canvas-confetti";
import type { Candidate } from "@/lib/types";
import { fetchCandidates } from "@/lib/data";
import { CLUE_MAX, DESCRIPTION_MAX, type AmigoStatus } from "@/lib/amigo";
import { Avatar } from "@/components/shared/Avatar";
import { ErrorScreen, Loading } from "@/components/shared/Screens";
import { NamePicker } from "@/components/vote/common";

const DRAFT_KEY = "amigo2026-draft";

interface Draft {
  /** 0 = quién sos, 1 = a quién le regalás, 2 = la pista */
  stage: number;
  name: string;
  recipientId: string;
  clue: string;
  description: string;
}

const EMPTY: Draft = { stage: 0, name: "", recipientId: "", clue: "", description: "" };

type Phase = "loading" | "error" | "form" | "sending" | "sent";

/** El amigo invisible: cada uno elige a quién le regala y deja una pista. Nada que ver con los premios. */
export function AmigoApp() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [done, setDone] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft>(EMPTY);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [c, status] = await Promise.all([
          fetchCandidates(),
          fetch("/api/amigo", { cache: "no-store" }).then((r) => r.json() as Promise<AmigoStatus>),
        ]);
        if (cancelled) return;
        setCandidates(c);
        setDone(status.done ?? []);
        try {
          const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null") as Draft | null;
          const me = c.find((x) => x.name === saved?.name);
          if (saved && me && !status.done.includes(me.id)) setDraft({ ...EMPTY, ...saved });
        } catch {}
        setPhase("form");
      } catch (e) {
        if (cancelled) return;
        setErrorMsg(e instanceof Error ? e.message : "No pudimos cargar el amigo invisible.");
        setPhase("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (phase === "form") localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  }, [draft, phase]);

  const me = candidates.find((c) => c.name === draft.name);
  const recipient = candidates.find((c) => c.id === draft.recipientId && c.id !== me?.id);
  const clue = draft.clue.replace(/\s+/g, " ").trim();
  const doneNames = candidates.filter((c) => done.includes(c.id)).map((c) => c.name);
  // Ojo con delatarse sin querer.
  const saysOwnName = !!me && me.name.length > 2 && clue.toLowerCase().includes(me.name.toLowerCase());

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  async function send() {
    if (!me || !recipient || clue.length < 3) return;
    setPhase("sending");
    try {
      const res = await fetch("/api/amigo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ giver_id: me.id, recipient_id: recipient.id, clue, description: draft.description }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? `Error ${res.status}`);
      localStorage.removeItem(DRAFT_KEY);
      setPhase("sent");
    } catch (e) {
      alert(e instanceof Error ? e.message : "No se pudo mandar");
      setPhase("form");
    }
  }

  if (phase === "loading") return <Loading label="Envolviendo los regalos…" />;
  if (phase === "error") return <ErrorScreen message={errorMsg} />;
  if (phase === "sent") return <Sent name={draft.name} recipient={recipient} />;

  const canNext = draft.stage === 0 ? !!me && !done.includes(me.id) : draft.stage === 1 ? !!recipient : clue.length >= 3;

  return (
    <div className="gala-bg grain flex h-dvh flex-col">
      <main className="flex-1 overflow-y-auto px-4">
        <div className="safe-top mx-auto max-w-2xl pt-8 pb-6">
          <div className="text-center">
            <div className="text-6xl drop-shadow-[0_0_30px_rgba(233,196,106,0.5)]">🎁</div>
            <h1 className="mt-3 font-display text-[clamp(2.6rem,12vw,4.5rem)] leading-[0.95] italic">
              <span className="text-gold text-gold-shine">Amigo invisible</span>
            </h1>
            <p className="mt-2 text-xs tracking-[0.3em] text-muted uppercase">Paso {draft.stage + 1} de 3</p>
            <div className="rule-gold mx-auto my-5 w-32" />
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={draft.stage}
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30 }}
              transition={{ duration: 0.25 }}
            >
              {draft.stage === 0 && (
                <>
                  <NamePicker name={draft.name} onName={(name) => set({ name })} voters={doneNames} candidates={candidates} doneLabel="Ya eligió ✓" />
                  <p className="mt-3 text-center text-xs text-muted">
                    Se manda una sola vez.
                  </p>
                </>
              )}

              {draft.stage === 1 && (
                <>
                  <span className="mb-1 block text-center font-display text-2xl italic text-gold">
                    ¿A quién le regalás?
                  </span>
                  <p className="mb-4 text-center text-sm text-muted">Nadie más lo ve. Ni el organizador.</p>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {candidates
                      .filter((c) => c.id !== me?.id)
                      .map((c) => {
                        const selected = c.id === draft.recipientId;
                        return (
                          <motion.button
                            key={c.id}
                            type="button"
                            whileTap={{ scale: 0.95 }}
                            onClick={() => set({ recipientId: c.id })}
                            aria-pressed={selected}
                            className={`flex flex-col items-center gap-2 rounded-2xl p-3 transition ${
                              selected
                                ? "bg-gold/15 shadow-[0_0_0_2px_var(--color-gold)]"
                                : "bg-ink/60 shadow-[0_0_0_1px_rgba(233,196,106,0.25)]"
                            }`}
                          >
                            <span className="h-16 w-16 overflow-hidden rounded-full">
                              <Avatar candidate={c} textClass="text-xl" />
                            </span>
                            <span className={`font-semibold ${selected ? "text-gold" : "text-ivory/85"}`}>{c.name}</span>
                          </motion.button>
                        );
                      })}
                  </div>
                </>
              )}

              {draft.stage === 2 && recipient && (
                <>
                  <div className="mb-4 flex items-center justify-center gap-3">
                    <span className="h-14 w-14 overflow-hidden rounded-full">
                      <Avatar candidate={recipient} textClass="text-lg" />
                    </span>
                    <span className="text-left">
                      <span className="block text-xs tracking-[0.25em] text-muted uppercase">Le regalás a</span>
                      <span className="font-display text-3xl italic text-gold">{recipient.name}</span>
                    </span>
                  </div>
                  <label className="mb-5 block">
                    <span className="mb-2 block text-center text-ivory/85">
                      ¿Qué le regalás? <span className="text-muted">(opcional, se muestra cuando te descubren)</span>
                    </span>
                    <input
                      value={draft.description}
                      maxLength={DESCRIPTION_MAX}
                      placeholder="Ej.: Un mate con su cara grabada"
                      onChange={(e) => set({ description: e.target.value })}
                      className="min-h-14 w-full rounded-2xl border border-gold/25 bg-ink px-4 text-lg outline-none focus:border-gold"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-2 block text-center text-ivory/85">
                      Dejale una pista para que adivine que sos vos. Se lee en voz alta en la gala.
                    </span>
                    <textarea
                      value={draft.clue}
                      maxLength={CLUE_MAX}
                      rows={5}
                      placeholder="Ej.: Soy quien siempre llega tarde pero trae el hielo…"
                      onChange={(e) => set({ clue: e.target.value.replace(/\n/g, " ") })}
                      className="w-full resize-none rounded-2xl border border-gold/25 bg-ink px-4 py-3 text-lg outline-none focus:border-gold"
                    />
                  </label>
                  <div className="mt-1 flex justify-between text-xs text-muted">
                    <span className={saysOwnName ? "font-semibold text-red-300" : ""}>
                      {saysOwnName ? "¡Ojo! Pusiste tu nombre: te va a descubrir al toque." : "Ni tu nombre ni nada muy obvio."}
                    </span>
                    <span>
                      {draft.clue.length}/{CLUE_MAX}
                    </span>
                  </div>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      <footer className="safe-bottom shrink-0 border-t border-gold/15 bg-ink/85 px-4 pt-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl gap-3 pb-3">
          {draft.stage > 0 && (
            <button
              type="button"
              onClick={() => set({ stage: draft.stage - 1 })}
              className="min-h-14 rounded-full border border-gold/30 px-6 font-semibold"
            >
              Atrás
            </button>
          )}
          <button
            type="button"
            disabled={!canNext || phase === "sending"}
            onClick={() => (draft.stage < 2 ? set({ stage: draft.stage + 1 }) : void send())}
            className="btn-gold min-h-14 flex-1 rounded-full text-lg font-bold"
          >
            {phase === "sending"
              ? "Mandando…"
              : draft.stage === 0
                ? me
                  ? `Soy ${me.name}`
                  : "Elegí tu nombre"
                : draft.stage === 1
                  ? recipient
                    ? `Le regalo a ${recipient.name}`
                    : "Elegí a alguien"
                  : clue.length < 3
                    ? "Falta la pista"
                    : "Mandar 🎁"}
          </button>
        </div>
      </footer>
    </div>
  );
}

function Sent({ name, recipient }: { name: string; recipient: Candidate | undefined }) {
  useEffect(() => {
    const colors = ["#e9c46a", "#fbe7a8", "#a8792a", "#f6eedb", "#c0392b"];
    confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 }, colors });
  }, []);
  return (
    <main className="gala-bg grain flex min-h-dvh flex-col items-center justify-center p-8 text-center">
      <motion.div
        initial={{ scale: 0, rotate: -30 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 180, damping: 10 }}
        className="text-8xl"
      >
        🎁
      </motion.div>
      <h1 className="mt-6 font-display text-[clamp(2.75rem,13vw,5rem)] leading-none italic text-gold">¡Listo!</h1>
      <div className="rule-gold my-6 w-40" />
      <p className="max-w-sm text-lg text-ivory/85">
        Gracias, {name}. {recipient ? `Ahora a conseguirle algo a ${recipient.name}. ` : ""}Y ni una palabra hasta la
        gala. 🤫
      </p>
    </main>
  );
}
