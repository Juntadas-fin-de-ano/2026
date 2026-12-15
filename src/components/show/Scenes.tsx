"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import confetti from "canvas-confetti";
import type { AwardResult } from "@/lib/results";
import type { Candidate } from "@/lib/types";
import * as sfx from "@/lib/sfx";
import { speak } from "@/lib/speech";
import { Avatar } from "@/components/shared/Avatar";
import { NominatedScene } from "./NominatedScene";

const GOLD = ["#e9c46a", "#fbe7a8", "#a8792a", "#fff4cf", "#f6eedb"];

export function SceneWrap({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      className={`tv-safe absolute inset-0 flex flex-col items-center justify-center text-center ${className}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.45 } }}
      transition={{ duration: 0.6 }}
    >
      {children}
    </motion.div>
  );
}

export function Kicker({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, letterSpacing: "0.2em" }}
      animate={{ opacity: 1, letterSpacing: "0.55em" }}
      transition={{ delay, duration: 1.2, ease: "easeOut" }}
      className="text-[clamp(0.9rem,2.8vh,5rem)] font-semibold uppercase text-muted"
    >
      {children}
    </motion.div>
  );
}

function GoldRule({ delay = 0, width = "30vw" }: { delay?: number; width?: string }) {
  return (
    <motion.div
      className="rule-gold my-[3vh]"
      style={{ width }}
      initial={{ scaleX: 0, opacity: 0 }}
      animate={{ scaleX: 1, opacity: 1 }}
      transition={{ delay, duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }}
    />
  );
}

/** Los mismos dorados que .text-gold, de punta a punta del texto. */
const GOLD_STOPS: [number, [number, number, number]][] = [
  [0, [201, 152, 64]],
  [0.25, [244, 217, 140]],
  [0.45, [255, 244, 207]],
  [0.7, [233, 196, 106]],
  [1, [201, 152, 64]],
];

function goldAt(t: number): string {
  const i = Math.max(1, GOLD_STOPS.findIndex(([p]) => p >= t));
  const [p0, a] = GOLD_STOPS[i - 1];
  const [p1, b] = GOLD_STOPS[i];
  const k = (t - p0) / (p1 - p0);
  return `rgb(${a.map((c, j) => Math.round(c + (b[j] - c) * k)).join(",")})`;
}

/**
 * Texto dorado que entra letra por letra desde abajo. Cada letra lleva su color en vez de
 * usar .text-gold: background-clip con letras animadas adentro queda invisible en algunos navegadores.
 */
export function SplitReveal({ text, delay = 0, stagger = 0.035 }: { text: string; delay?: number; stagger?: number }) {
  const words = text.split(" ");
  const last = Math.max(1, Array.from(text.replaceAll(" ", "")).length - 1);
  let i = 0;
  return (
    <span aria-label={text}>
      {words.map((w, wi) => (
        <span key={wi} className="inline-block overflow-hidden pb-[0.12em] align-bottom whitespace-nowrap">
          {Array.from(w).map((ch) => {
            const color = goldAt(Math.min(1, i / last));
            const d = delay + i++ * stagger;
            return (
              <motion.span
                key={d}
                className="inline-block"
                style={{ color }}
                initial={{ y: "110%" }}
                animate={{ y: "0%" }}
                transition={{ delay: d, type: "spring", stiffness: 140, damping: 16 }}
              >
                {ch}
              </motion.span>
            );
          })}
          {wi < words.length - 1 && <span className="inline-block">&nbsp;</span>}
        </span>
      ))}
    </span>
  );
}

/* ================= a) Intro ================= */

export function IntroScene({ result, index, total }: { result: AwardResult; index: number; total: number }) {
  useEffect(() => {
    sfx.whoosh();
    const t = setTimeout(() => sfx.shimmer(), 1100);
    return () => clearTimeout(t);
  }, []);
  const { award } = result;
  const num = String(index + 1).padStart(2, "0");

  return (
    <SceneWrap>
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-0 flex items-center justify-center font-display text-[78vh] leading-none italic select-none"
        style={{ color: "transparent", WebkitTextStroke: "0.25vh rgba(233,196,106,0.14)" }}
        initial={{ scale: 1.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 2.4, ease: [0.2, 0.8, 0.2, 1] }}
      >
        {num}
      </motion.div>

      <Kicker>
        Premio {index + 1} de {total}
      </Kicker>
      <motion.div
        className="my-[2.5vh] text-[clamp(4rem,19vh,30rem)] leading-none drop-shadow-[0_0_6vh_rgba(233,196,106,0.45)]"
        initial={{ scale: 0, rotate: -50, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ delay: 0.5, type: "spring", stiffness: 110, damping: 10 }}
      >
        {award.emoji ?? "🏆"}
      </motion.div>
      <h1 className="max-w-[88vw] font-display text-[clamp(3rem,12vh,20rem)] leading-[0.95] font-medium text-balance italic">
        <SplitReveal text={award.title} delay={0.9} />
      </h1>
      <GoldRule delay={1.6} />
    </SceneWrap>
  );
}

/* ================= b) Nominados ================= */

export function NomineesScene({ result }: { result: AwardResult }) {
  return result.award.nominated && result.nominees.length > 0 ? (
    <NominatedScene nominees={result.nominees} />
  ) : (
    <PeopleScene result={result} />
  );
}

function PeopleScene({ result }: { result: AwardResult }) {
  const nominees = result.nominees.map((t) => t.candidate);
  const [active, setActive] = useState(-1);
  const n = nominees.length;

  useEffect(() => {
    if (n === 0) return;
    sfx.whoosh(1);
    let i = -1;
    let interval: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      const step = () => {
        i = (i + 1) % n;
        setActive(i);
        sfx.tick(0.8 + (i % 3) * 0.12);
      };
      step();
      interval = setInterval(step, 1300);
    }, 1800 + n * 120);
    return () => {
      clearTimeout(start);
      if (interval) clearInterval(interval);
    };
  }, [n]);

  if (n === 0) {
    return (
      <SceneWrap>
        <div className="text-[18vh]">🦗</div>
        <h1 className="font-display text-[11vh] italic text-gold">Nadie votó en este premio</h1>
        <p className="mt-[2vh] text-[4vh] text-ivory/70">Escándalo nacional. Seguimos.</p>
      </SceneWrap>
    );
  }

  const cardW = n <= 3 ? "20vw" : n <= 5 ? "15vw" : n <= 6 ? "12.5vw" : "10vw";
  const nameSize = n <= 5 ? "4vh" : "3.2vh";

  return (
    <SceneWrap className="justify-start">
      <motion.h1
        className="mt-[2vh] font-display text-[clamp(2.5rem,10vh,16rem)] italic"
        initial={{ opacity: 0, y: "-4vh" }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9 }}
      >
        <span className="text-gold">Los nominados son…</span>
      </motion.h1>
      <div className="relative mt-auto mb-auto flex w-full items-end justify-center gap-[2.2vw]">
        {nominees.map((c, i) => {
          const isActive = i === active;
          return (
            <motion.div
              key={c.id}
              className="relative flex flex-col items-center"
              style={{ width: cardW }}
              initial={{ opacity: 0, y: "10vh" }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.8 + i * 0.12, type: "spring", stiffness: 90, damping: 14 }}
            >
              {isActive && (
                <motion.div
                  layoutId="beam"
                  className="pointer-events-none absolute bottom-[30%] left-1/2 z-0 h-[130vh] w-[34vw] -translate-x-1/2 bg-linear-to-b from-transparent via-[rgba(255,240,200,0.08)] to-[rgba(255,240,200,0.28)] mix-blend-screen blur-[0.6vh] [clip-path:polygon(46%_0,54%_0,100%_100%,0_100%)]"
                  transition={{ type: "spring", stiffness: 70, damping: 16 }}
                />
              )}
              <motion.div
                className="relative z-10 aspect-[3/4] w-full overflow-hidden rounded-[2vh]"
                animate={{
                  scale: isActive ? 1.1 : active === -1 ? 1 : 0.94,
                  filter: isActive || active === -1 ? "brightness(1.05) grayscale(0)" : "brightness(0.35) grayscale(0.5)",
                }}
                transition={{ type: "spring", stiffness: 120, damping: 18 }}
                style={{
                  boxShadow: isActive
                    ? "0 0 0 0.4vh #e9c46a, 0 0 8vh 1vh rgba(233,196,106,0.55)"
                    : "0 0 0 0.15vh rgba(233,196,106,0.35)",
                }}
              >
                <Avatar candidate={c} textClass="text-[8vh]" />
              </motion.div>
              {isActive && (
                <motion.div
                  layoutId="floor"
                  className="absolute -bottom-[4vh] z-0 h-[6vh] w-[140%] rounded-[50%] bg-[radial-gradient(ellipse,rgba(255,240,200,0.45),transparent_70%)]"
                  transition={{ type: "spring", stiffness: 70, damping: 16 }}
                />
              )}
              <motion.div
                className="relative z-10 mt-[2.4vh] max-w-full truncate font-semibold"
                style={{ fontSize: nameSize }}
                animate={{ color: isActive ? "#fbe7a8" : "rgba(246,238,219,0.7)" }}
              >
                {c.name}
              </motion.div>
            </motion.div>
          );
        })}
      </div>
    </SceneWrap>
  );
}

/* ================= c) Redoble ================= */

export function DrumrollScene({ onDone, label = "Y el premio es para…" }: { onDone: () => void; label?: string }) {
  const [count, setCount] = useState<number | null>(null);
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    sfx.drumroll(4.3);
    const ts = [
      setTimeout(() => (setCount(3), sfx.tick(1.2)), 1200),
      setTimeout(() => (setCount(2), sfx.tick(1.3)), 2200),
      setTimeout(() => (setCount(1), sfx.tick(1.45)), 3200),
      setTimeout(() => doneRef.current(), 4350),
    ];
    return () => ts.forEach(clearTimeout);
  }, []);

  return (
    <SceneWrap className="bg-black/55">
      <motion.div
        className="flex flex-col items-center"
        animate={{ x: [0, -3, 4, -2, 3, 0], y: [0, 2, -3, 3, -1, 0] }}
        transition={{ duration: 0.25, repeat: Infinity }}
      >
        <motion.p
          className="font-display text-[clamp(2rem,8vh,12rem)] italic text-ivory/90"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8 }}
        >
          {label}
        </motion.p>
        <div className="relative mt-[2vh] flex h-[48vh] items-center justify-center">
          <AnimatePresence mode="popLayout">
            {count !== null && (
              <motion.span
                key={count}
                className="font-display text-[44vh] leading-none italic text-gold drop-shadow-[0_0_8vh_rgba(233,196,106,0.6)]"
                initial={{ scale: 2.2, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.4, opacity: 0 }}
                transition={{ type: "spring", stiffness: 260, damping: 18 }}
              >
                {count}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </SceneWrap>
  );
}

/* ================= d) Revelación ================= */

export function celebrate() {
  const fire = (opts: confetti.Options) => confetti({ colors: GOLD, ticks: 320, zIndex: 50, ...opts });
  fire({ particleCount: 180, spread: 75, startVelocity: 75, angle: 60, origin: { x: 0, y: 0.95 } });
  fire({ particleCount: 180, spread: 75, startVelocity: 75, angle: 120, origin: { x: 1, y: 0.95 } });
  const t1 = setTimeout(() => fire({ particleCount: 220, spread: 160, startVelocity: 45, scalar: 1.4, origin: { x: 0.5, y: 0.35 } }), 350);
  const t2 = setTimeout(() => {
    fire({ particleCount: 120, spread: 70, startVelocity: 65, angle: 60, origin: { x: 0, y: 0.9 } });
    fire({ particleCount: 120, spread: 70, startVelocity: 65, angle: 120, origin: { x: 1, y: 0.9 } });
  }, 1300);
  return () => {
    clearTimeout(t1);
    clearTimeout(t2);
  };
}

export function WinnerPhoto({ candidate, size, delay = 0 }: { candidate: Candidate; size: string; delay?: number }) {
  return (
    <motion.div
      className="relative"
      style={{ width: size, height: size }}
      initial={{ scale: 3, opacity: 0, filter: "blur(3vh)" }}
      animate={{ scale: 1, opacity: 1, filter: "blur(0vh)" }}
      transition={{ delay, duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
    >
      <motion.div
        className="absolute -inset-[1.4vh] rounded-full bg-[conic-gradient(from_0deg,#a8792a,#fbe7a8,#e9c46a,#6b4b16,#fbe7a8,#a8792a)]"
        animate={{ rotate: 360 }}
        transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
      />
      <div className="absolute -inset-[5vh] rounded-full bg-[radial-gradient(circle,rgba(233,196,106,0.4),transparent_65%)] blur-2xl" />
      <div className="relative h-full w-full overflow-hidden rounded-full border-[0.6vh] border-ink">
        <Avatar candidate={candidate} textClass="text-[14vh]" />
      </div>
    </motion.div>
  );
}

export function RevealScene({
  result,
  onPick,
}: {
  result: AwardResult;
  /** Si hay empate, se toca al ganador (o se aprieta 1, 2…). */
  onPick?: (candidateId: string) => void;
}) {
  const { winners, isTie, award, chosen } = result;

  useEffect(() => {
    if (winners.length === 0) {
      sfx.boom(0.8);
      return;
    }
    sfx.crash();
    const t = setTimeout(() => sfx.fanfare(), isTie ? 500 : 250);
    const stop = celebrate();
    return () => {
      clearTimeout(t);
      stop();
      confetti.reset();
    };
  }, [winners.length, isTie]);

  if (winners.length === 0) {
    return (
      <SceneWrap>
        <div className="text-[16vh]">🏜️</div>
        <h1 className="font-display text-[13vh] italic text-gold">Premio desierto</h1>
        <p className="mt-[2vh] text-[4vh] text-ivory/70">Nadie se lo ganó. Ni votando.</p>
      </SceneWrap>
    );
  }

  if (isTie) {
    const size = winners.length <= 2 ? "36vh" : winners.length <= 3 ? "28vh" : "20vh";
    return (
      <SceneWrap>
        <motion.h1
          className="font-display text-[clamp(4rem,22vh,36rem)] leading-none font-bold italic"
          initial={{ scale: 5, rotate: -18, opacity: 0 }}
          animate={{ scale: 1, rotate: -4, opacity: 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 14 }}
        >
          <span className="text-gold text-gold-shine">¡EMPATE!</span>
        </motion.h1>
        <motion.p
          className="mt-[1vh] mb-[5vh] text-[3.6vh] text-ivory/80"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
        >
          {onPick ? `${award.title}: ¿quién se lo lleva? Tocá al ganador` : `${award.title}: se lo reparten`}
        </motion.p>
        <div className="flex items-start justify-center gap-[5vw]">
          {winners.map((w, i) => (
            <button
              key={w.id}
              type="button"
              disabled={!onPick}
              aria-label={`Gana ${w.name}`}
              onClick={(e) => {
                // Que el clic no avance la gala.
                e.stopPropagation();
                onPick?.(w.id);
              }}
              className="group flex flex-col items-center rounded-[4vh] p-[2vh] transition enabled:cursor-pointer enabled:hover:bg-gold/10 enabled:focus-visible:bg-gold/10 enabled:focus-visible:outline-none"
            >
              <div className="transition duration-300 group-enabled:group-hover:scale-105">
                <WinnerPhoto candidate={w} size={size} delay={0.9 + i * 0.35} />
              </div>
              <motion.div
                className="mt-[4vh] font-display text-[clamp(2rem,7vh,12rem)] leading-none italic text-gold"
                initial={{ opacity: 0, y: "3vh" }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 1.6 + i * 0.35 }}
              >
                {w.name}
              </motion.div>
              {onPick && (
                <motion.span
                  className="mt-[2vh] rounded-full border border-gold/50 px-[1.2em] py-[0.3em] text-[clamp(0.9rem,2.4vh,4rem)] font-semibold text-gold/90 transition group-hover:bg-gold group-hover:text-ink"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 2.2 + i * 0.35 }}
                >
                  {i + 1} · Gana {w.name}
                </motion.span>
              )}
            </button>
          ))}
        </div>
      </SceneWrap>
    );
  }

  const w = winners[0];
  return (
    <SceneWrap>
      <motion.div
        className="mb-[3.5vh] text-[clamp(1rem,3.4vh,6rem)] text-ivory/80"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
      >
        {award.emoji} {award.title}
        {chosen && <span className="text-gold"> · desempatado a dedo ☝️</span>}
      </motion.div>
      <WinnerPhoto candidate={w} size="46vh" />
      <h1 className="mt-[5vh] font-display text-[clamp(4rem,16vh,28rem)] leading-[0.9] font-semibold italic">
        <SplitReveal text={w.name} delay={0.7} stagger={0.06} />
      </h1>
    </SceneWrap>
  );
}

/** Agranda el texto todo lo posible sin que se salga de la caja. */
function FitText({ children, max = 12 }: { children: ReactNode; /** Tamaño máximo, en vh. */ max?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const b = box.current;
    const t = inner.current;
    if (!b || !t) return;
    const fit = () => {
      let lo = 1;
      let hi = max;
      for (let k = 0; k < 9; k++) {
        const mid = (lo + hi) / 2;
        t.style.fontSize = `${mid}vh`;
        if (t.offsetHeight <= b.clientHeight && t.scrollWidth <= b.clientWidth) lo = mid;
        else hi = mid;
      }
      t.style.fontSize = `${lo}vh`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    // La tipografía puede terminar de cargar después.
    document.fonts?.ready.then(fit).catch(() => {});
    return () => ro.disconnect();
  }, [children, max]);
  return (
    <div ref={box} className="flex min-h-0 w-full flex-1 items-center justify-center">
      <div ref={inner} className="max-w-full">
        {children}
      </div>
    </div>
  );
}

/* ================= a2) Descripción, leída en voz alta ================= */

export function DescriptionScene({ result }: { result: AwardResult }) {
  const { award } = result;
  const text = award.description?.trim() || award.title;
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    sfx.shimmer();
    let stop = () => {};
    // Un respiro para que entre la animación antes de que arranque la voz.
    const t = setTimeout(() => {
      setSpeaking(true);
      stop = speak(text, () => setSpeaking(false));
    }, 900);
    return () => {
      clearTimeout(t);
      stop();
    };
  }, [text]);

  return (
    <SceneWrap>
      <Kicker>
        {award.emoji ?? "🏆"} {award.title}
      </Kicker>
      <GoldRule delay={0.3} width="20vw" />
      <FitText>
      <motion.p
        className="font-display leading-[1.15] text-pretty italic text-ivory"
        initial={{ opacity: 0, y: "3vh", filter: "blur(1vh)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0vh)" }}
        transition={{ delay: 0.4, duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }}
      >
        <span className="text-[#e9c46a]">“</span>
        {text}
        <span className="text-[#e9c46a]">”</span>
      </motion.p>
      </FitText>
      <div className="mt-[2vh] flex shrink-0 h-[6vh] items-center gap-[0.6vw]" aria-hidden>
        {Array.from({ length: 9 }).map((_, k) => (
          <motion.span
            key={k}
            className="w-[0.5vw] rounded-full bg-gold/70"
            animate={speaking ? { height: ["1vh", `${2 + ((k * 7) % 5)}vh`, "1vh"] } : { height: "1vh" }}
            transition={speaking ? { duration: 0.5 + (k % 3) * 0.15, repeat: Infinity, delay: k * 0.05 } : { duration: 0.3 }}
          />
        ))}
      </div>
    </SceneWrap>
  );
}

/* ================= Final ================= */

export function FinalScene({ results }: { results: AwardResult[] }) {
  useEffect(() => {
    sfx.fanfare();
    const stop = celebrate();
    return () => {
      stop();
      confetti.reset();
    };
  }, []);

  const n = results.length;
  const cols = n <= 4 ? Math.max(n, 1) : n <= 8 ? 4 : 5;
  const rows = Math.ceil(n / cols);
  const photo = Math.min(19, 50 / rows);

  return (
    <SceneWrap className="justify-start">
      <Kicker>Edición 2026</Kicker>
      <h1 className="mt-[1vh] font-display text-[clamp(3rem,11vh,18rem)] leading-none italic">
        <SplitReveal text="Los ganadores" delay={0.3} />
      </h1>
      <GoldRule delay={0.8} width="40vw" />
      <div
        className="grid w-full flex-1 content-center gap-x-[2.5vw] gap-y-[4vh]"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {results.map((r, i) => (
          <motion.div
            key={r.award.id}
            className="flex flex-col items-center"
            initial={{ opacity: 0, y: "6vh", scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: 1 + i * 0.25, type: "spring", stiffness: 90, damping: 14 }}
          >
            <div className="flex justify-center" style={{ height: `${photo}vh` }}>
              {r.winners.length === 0 ? (
                <div
                  className="flex aspect-square h-full items-center justify-center rounded-full border border-gold/30 text-[5vh]"
                >
                  🏜️
                </div>
              ) : (
                r.winners.map((w, wi) => (
                  <div
                    key={w.id}
                    className="aspect-square h-full overflow-hidden rounded-full"
                    style={{
                      marginLeft: wi > 0 ? `-${photo * 0.35}vh` : 0,
                      boxShadow: "0 0 0 0.35vh #e9c46a, 0 0 4vh rgba(233,196,106,0.35)",
                    }}
                  >
                    <Avatar candidate={w} textClass="text-[5vh]" />
                  </div>
                ))
              )}
            </div>
            <div className="mt-[1.8vh] max-w-full truncate font-display text-[clamp(1.2rem,4vh,7rem)] leading-tight italic text-gold">
              {r.winners.length ? r.winners.map((w) => w.name).join(" & ") : "Desierto"}
            </div>
            <div className="max-w-full truncate text-[clamp(0.8rem,2.2vh,4rem)] text-ivory/70">
              {r.award.emoji} {r.award.title}
            </div>
          </motion.div>
        ))}
      </div>
    </SceneWrap>
  );
}
