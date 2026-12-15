"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import confetti from "canvas-confetti";
import type { Candidate } from "@/lib/types";
import { giftOrder, type Gift } from "@/lib/amigo";
import * as sfx from "@/lib/sfx";
import { speak, unlockSpeech } from "@/lib/speech";
import { Avatar } from "@/components/shared/Avatar";
import { ErrorScreen, Loading } from "@/components/shared/Screens";
import { Backdrop } from "@/components/show/Backdrop";
import { DrumrollScene, Kicker, SceneWrap, SplitReveal, WinnerPhoto, celebrate } from "@/components/show/Scenes";

const POS_KEY = "amigo2026-gala";

/** Por cada regalo: para quién, la pista, el redoble y quién le regala. */
const STEPS = ["para", "pista", "redoble", "revelacion"] as const;

interface Pos {
  gift: number;
  step: number;
}

async function fetchGala(adminKey: string): Promise<{ gifts: Gift[]; candidates: Candidate[] }> {
  const res = await fetch("/api/amigo/gala", { headers: { "x-admin-key": adminKey }, cache: "no-store" });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? `Error ${res.status}`);
  return json;
}

/** La gala del amigo invisible, aparte de la de los premios. Se maneja con el teclado o tocando la pantalla. */
export function AmigoGala({ adminKey }: { adminKey: string }) {
  const [data, setData] = useState<{ gifts: Gift[]; candidates: Candidate[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  // Hasta que carguen los datos se ve "Cargando…", así que leer localStorage acá no rompe la hidratación.
  const [pos, setPos] = useState<Pos>(() => {
    try {
      return (JSON.parse(localStorage.getItem(POS_KEY) ?? "null") as Pos | null) ?? { gift: 0, step: 0 };
    } catch {
      return { gift: 0, step: 0 };
    }
  });

  useEffect(() => {
    fetchGala(adminKey).then(setData, (e) => setError(e instanceof Error ? e.message : "No se pudo cargar"));
  }, [adminKey]);

  const people = useMemo(() => new Map((data?.candidates ?? []).map((c) => [c.id, c])), [data]);
  const gifts = useMemo(
    () => (data ? giftOrder(data.gifts, data.candidates.map((c) => c.id)) : []),
    [data],
  );
  const total = gifts.length;

  const go = useCallback(
    (p: Pos) => {
      const gift = Math.max(0, Math.min(total, p.gift));
      const next = { gift, step: gift === total ? 0 : Math.max(0, Math.min(STEPS.length - 1, p.step)) };
      setPos(next);
      localStorage.setItem(POS_KEY, JSON.stringify(next));
    },
    [total],
  );
  const next = useCallback(
    () => go(pos.step < STEPS.length - 1 && pos.gift < total ? { ...pos, step: pos.step + 1 } : { gift: pos.gift + 1, step: 0 }),
    [go, pos, total],
  );
  const prev = useCallback(
    () => go(pos.step > 0 ? { ...pos, step: pos.step - 1 } : { gift: pos.gift - 1, step: STEPS.length - 1 }),
    [go, pos],
  );

  useEffect(() => {
    if (!started) return;
    const onKey = (e: KeyboardEvent) => {
      if (["Space", "ArrowRight", "PageDown", "Enter", "ArrowDown"].includes(e.code)) {
        e.preventDefault();
        next();
      } else if (["ArrowLeft", "PageUp", "Backspace", "ArrowUp"].includes(e.code)) {
        e.preventDefault();
        prev();
      } else if (e.code === "KeyR") {
        go({ gift: 0, step: 0 });
      } else if (e.code === "KeyF") {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else document.documentElement.requestFullscreen?.().catch(() => {});
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [started, next, prev, go]);

  async function start() {
    sfx.unlock();
    unlockSpeech();
    try {
      await document.documentElement.requestFullscreen?.({ navigationUI: "hide" });
    } catch {}
    await fetchGala(adminKey).then(setData, () => {}); // pistas frescas
    setStarted(true);
  }

  if (error && !data) return <ErrorScreen message={error} />;
  if (!data) return <Loading label="Envolviendo los regalos…" />;

  const gift = gifts[pos.gift];
  const giver = gift && people.get(gift.giver_id);
  const recipient = gift && people.get(gift.recipient_id);
  const step = STEPS[pos.step];

  return (
    <div className="fixed inset-0 overflow-hidden bg-ink text-ivory select-none" onClick={started ? next : undefined}>
      <Backdrop intensity={step === "revelacion" ? 2.2 : step === "redoble" ? 1.6 : 1} />
      {!started ? (
        <Start total={total} resume={pos.gift > 0 || pos.step > 0} onStart={start} onRestart={() => go({ gift: 0, step: 0 })} />
      ) : (
        <AnimatePresence mode="wait">
          {total === 0 ? (
            <SceneWrap key="vacio">
              <div className="text-[14vh]">🫥</div>
              <h1 className="font-display text-[10vh] italic text-gold">Nadie eligió todavía</h1>
            </SceneWrap>
          ) : !gift || !giver || !recipient ? (
            <Final key="final" gifts={gifts} people={people} />
          ) : step === "para" ? (
            <ForScene key={`${pos.gift}-para`} recipient={recipient} index={pos.gift} total={total} />
          ) : step === "pista" ? (
            <ClueScene key={`${pos.gift}-pista`} clue={gift.clue} recipient={recipient} />
          ) : step === "redoble" ? (
            <DrumrollScene key={`${pos.gift}-redoble`} label={`A ${recipient.name} le regala…`} onDone={next} />
          ) : (
            <RevealScene
              key={`${pos.gift}-revelacion`}
              giver={giver}
              recipient={recipient}
              description={gift.description}
            />
          )}
        </AnimatePresence>
      )}
      {started && total > 0 && pos.gift < total && (
        <div className="pointer-events-none absolute right-[2vw] bottom-[1.5vh] text-[1.4vh] tracking-widest text-ivory/25">
          {pos.gift + 1}/{total} · {pos.step + 1}/{STEPS.length}
        </div>
      )}
    </div>
  );
}

function Start({
  total,
  resume,
  onStart,
  onRestart,
}: {
  total: number;
  resume: boolean;
  onStart: () => void;
  onRestart: () => void;
}) {
  return (
    <div className="tv-safe absolute inset-0 flex flex-col items-center justify-center text-center">
      <motion.div
        className="text-[16vh]"
        initial={{ scale: 0, rotate: -20 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 160, damping: 10 }}
      >
        🎁
      </motion.div>
      <h1 className="font-display text-[clamp(4rem,17vh,28rem)] leading-none italic">
        <span className="text-gold text-gold-shine">Amigo invisible</span>
      </h1>
      <div className="rule-gold my-[4vh] w-[30vw]" />
      <p className="text-[3vh] text-ivory/70">
        {total === 0 ? "Todavía nadie eligió." : `${total} ${total === 1 ? "regalo" : "regalos"} por descubrir`}
      </p>
      <div className="mt-[5vh] flex gap-[2vw]">
        <button onClick={onStart} className="btn-gold rounded-full px-[3em] py-[0.8em] text-[3vh] font-bold">
          {resume ? "Seguir" : "Comenzar"}
        </button>
        {resume && (
          <button
            onClick={onRestart}
            className="rounded-full border border-gold/40 px-[2em] py-[0.8em] text-[3vh] font-semibold text-gold"
          >
            Desde el principio
          </button>
        )}
      </div>
      <p className="mt-[4vh] text-[2vh] text-muted">→ o clic avanza · ← vuelve · F pantalla completa</p>
    </div>
  );
}

function ForScene({ recipient, index, total }: { recipient: Candidate; index: number; total: number }) {
  useEffect(() => sfx.whoosh(1.2), []);
  return (
    <SceneWrap>
      <Kicker>
        Regalo {index + 1} de {total}
      </Kicker>
      <motion.p
        className="mt-[3vh] font-display text-[clamp(2rem,7vh,12rem)] italic text-ivory/80"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
      >
        Para…
      </motion.p>
      <div className="mt-[3vh]">
        <WinnerPhoto candidate={recipient} size="38vh" delay={0.6} />
      </div>
      <h1 className="mt-[4vh] font-display text-[clamp(3rem,13vh,22rem)] leading-[0.9] font-semibold italic">
        <SplitReveal text={recipient.name} delay={1.2} stagger={0.06} />
      </h1>
      <motion.p
        className="mt-[3vh] text-[3.2vh] text-ivory/70"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2.2 }}
      >
        ¿Quién te regala? 🎁
      </motion.p>
    </SceneWrap>
  );
}

function ClueScene({ clue, recipient }: { clue: string; recipient: Candidate }) {
  useEffect(() => {
    sfx.whoosh(1);
    let stop = () => {};
    const t = setTimeout(() => (stop = speak(clue)), 1200);
    return () => {
      clearTimeout(t);
      stop();
    };
  }, [clue]);
  // Hasta 1000 letras: cuanto más larga, más chica, para que entre en la pantalla.
  const size =
    clue.length > 700 ? "3.4vh" : clue.length > 450 ? "4.2vh" : clue.length > 280 ? "5vh" : clue.length > 180 ? "6vh" : clue.length > 90 ? "8vh" : "11vh";
  return (
    <SceneWrap>
      <Kicker>La pista para {recipient.name}</Kicker>
      <div className="relative mt-[6vh] max-w-[80vw]">
        <span className="absolute -top-[10vh] -left-[5vw] font-display text-[32vh] leading-none text-gold/25">“</span>
        <motion.blockquote
          className={`relative font-display italic text-ivory text-balance ${clue.length > 280 ? "leading-[1.25]" : "leading-[1.08]"}`}
          style={{ fontSize: `clamp(2rem, ${size}, 18rem)` }}
          initial={{ opacity: 0, y: "3vh", filter: "blur(1vh)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0vh)" }}
          transition={{ duration: 1, ease: "easeOut" }}
        >
          {clue}
        </motion.blockquote>
      </div>
      <motion.p
        className="mt-[6vh] text-[3.2vh] font-semibold text-gold"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2.5 }}
      >
        ¿De quién es? Que arriesgue {recipient.name} 🤔
      </motion.p>
    </SceneWrap>
  );
}

function RevealScene({
  giver,
  recipient,
  description,
}: {
  giver: Candidate;
  recipient: Candidate;
  description: string | null;
}) {
  useEffect(() => {
    sfx.crash();
    const t = setTimeout(() => sfx.fanfare(), 250);
    const stop = celebrate();
    return () => {
      clearTimeout(t);
      stop();
      confetti.reset();
    };
  }, []);
  return (
    <SceneWrap>
      <motion.div
        className="mb-[3.5vh] text-[clamp(1rem,3.4vh,6rem)] text-ivory/80"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
      >
        🎁 Le regala a {recipient.name}
      </motion.div>
      <WinnerPhoto candidate={giver} size={description ? "36vh" : "46vh"} />
      <h1 className="mt-[5vh] font-display text-[clamp(4rem,16vh,28rem)] leading-[0.9] font-semibold italic">
        <SplitReveal text={giver.name} delay={0.7} stagger={0.06} />
      </h1>
      {description && (
        <motion.p
          className="mt-[4vh] max-w-[75vw] rounded-[2vh] bg-ink/60 px-[1.2em] py-[0.5em] text-[clamp(1.2rem,4vh,6rem)] leading-tight text-balance text-ivory"
          initial={{ opacity: 0, y: "3vh" }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.8 }}
        >
          🎁 {description}
        </motion.p>
      )}
    </SceneWrap>
  );
}

/** Todos los regalos juntos, en el orden en que salieron. */
function Final({ gifts, people }: { gifts: Gift[]; people: Map<string, Candidate> }) {
  useEffect(() => {
    sfx.fanfare();
    const stop = celebrate();
    return () => {
      stop();
      confetti.reset();
    };
  }, []);
  const cols = gifts.length > 4 ? 2 : 1;
  return (
    <SceneWrap>
      <h1 className="font-display text-[clamp(3rem,11vh,18rem)] leading-none italic">
        <span className="text-gold text-gold-shine">¡Felices fiestas!</span>
      </h1>
      <div className="rule-gold my-[3vh] w-[30vw]" />
      <div className="grid gap-x-[5vw] gap-y-[2vh]" style={{ gridTemplateColumns: `repeat(${cols}, auto)` }}>
        {gifts.map((g, i) => {
          const from = people.get(g.giver_id);
          const to = people.get(g.recipient_id);
          if (!from || !to) return null;
          return (
            <motion.div
              key={g.giver_id}
              className="flex items-center gap-[1.2vw] text-[3vh]"
              initial={{ opacity: 0, x: "-3vw" }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.5 + i * 0.15 }}
            >
              <Face candidate={from} />
              <span className="font-semibold">{from.name}</span>
              <span className="text-gold">🎁 →</span>
              <Face candidate={to} />
              <span className="font-semibold">{to.name}</span>
            </motion.div>
          );
        })}
      </div>
    </SceneWrap>
  );
}

function Face({ candidate }: { candidate: Candidate }) {
  return (
    <span className="block size-[7vh] shrink-0 overflow-hidden rounded-full shadow-[0_0_0_0.3vh_#e9c46a]">
      <Avatar candidate={candidate} textClass="text-[2.4vh]" />
    </span>
  );
}
