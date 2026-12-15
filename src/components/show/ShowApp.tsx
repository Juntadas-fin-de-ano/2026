"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useShowState } from "@/lib/useShowState";
import { computeAll, type AwardResult } from "@/lib/results";
import { MAP, RECAP, STEPS, isFinal, isMap, isRecap, nextPos, prevPos, skipEmptyDescriptions, stepName } from "@/lib/showFlow";
import { youtubeId } from "@/lib/media";
import * as sfx from "@/lib/sfx";
import { unlockSpeech } from "@/lib/speech";
import { ErrorScreen, Loading } from "@/components/shared/Screens";
import { Backdrop } from "./Backdrop";
import { DescriptionScene, DrumrollScene, FinalScene, IntroScene, NomineesScene, RevealScene } from "./Scenes";
import { WhyScene } from "./WhyScene";
import { MapScene } from "./MapScene";
import { RecapScene } from "./RecapScene";
import type { RecapSlide } from "@/lib/recap";

export function ShowApp({ adminKey }: { adminKey: string }) {
  const { data, error, recap, pos, go, reload, chooseWinner } = useShowState(adminKey);
  const [started, setStarted] = useState(false);
  const [cursorHidden, setCursorHidden] = useState(false);

  const results = useMemo(
    () => (data ? computeAll(data) : []),
    [data],
  );
  const total = results.length;
  const final = isFinal(pos, total);
  const onMap = isMap(pos);
  const onRecap = isRecap(pos);
  const done = data?.settings.show_done ?? [];
  const allDone = total > 0 && results.every((r) => done.includes(r.award.id));

  // De qué premio se viene (para el zoom de vuelta al mapa). Estado derivado durante el render.
  const [trail, setTrail] = useState({ cur: pos.award, prev: null as number | null });
  if (trail.cur !== pos.award) setTrail({ cur: pos.award, prev: trail.cur });

  const skip = useMemo(() => skipEmptyDescriptions(results.map((r) => r.award)), [results]);
  const next = useCallback(() => {
    if (!isMap(pos)) go(nextPos(pos, total, recap.length, skip));
  }, [go, pos, total, recap.length, skip]);
  const prev = useCallback(() => go(prevPos(pos, total, skip)), [go, pos, total, skip]);

  // Teclado y controles de presentación (los clickers mandan PageDown/PageUp).
  useEffect(() => {
    if (!started) return;
    const onKey = (e: KeyboardEvent) => {
      if (isMap(pos)) {
        // En el mapa: 1-9 elige un lugar; 0, la fuente (rewind); Enter/Espacio va a la final cuando están todos.
        const n = Number(e.key);
        if (n >= 1 && n <= total) go({ award: n - 1, step: 0 });
        else if (e.key === "0") go({ award: RECAP, step: 0 });
        else if (["Space", "Enter"].includes(e.code) && allDone) go({ award: total, step: 0 });
        else if (e.code === "KeyF") toggleFullscreen();
        return;
      }
      // Empate en la revelación: 1, 2… elige al ganador.
      const tied = results[pos.award];
      const n = Number(e.key);
      if (stepName(pos.step) === "reveal" && tied?.isTie && n >= 1 && n <= tied.winners.length) {
        chooseWinner(tied.award.id, tied.winners[n - 1].id);
        return;
      }
      if (["Space", "ArrowRight", "PageDown", "Enter", "ArrowDown"].includes(e.code)) {
        e.preventDefault();
        next();
      } else if (["ArrowLeft", "PageUp", "Backspace", "ArrowUp"].includes(e.code)) {
        e.preventDefault();
        prev();
      } else if (e.code === "KeyM" || e.code === "Escape") {
        go({ award: MAP, step: 0 });
      } else if (e.code === "KeyR") {
        go({ award: pos.award, step: 0 });
      } else if (e.code === "KeyF") {
        toggleFullscreen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [started, next, prev, go, pos, total, allDone, results, chooseWinner]);

  // Esconder el cursor tras 2.5 s quieto.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const onMove = () => {
      setCursorHidden(false);
      clearTimeout(t);
      t = setTimeout(() => setCursorHidden(true), 2500);
    };
    onMove();
    window.addEventListener("mousemove", onMove);
    return () => {
      clearTimeout(t);
      window.removeEventListener("mousemove", onMove);
    };
  }, []);

  async function start() {
    sfx.unlock();
    unlockSpeech();
    try {
      await document.documentElement.requestFullscreen?.({ navigationUI: "hide" });
    } catch {}
    await reload(); // votos frescos
    setStarted(true);
  }

  if (error && !data) return <ErrorScreen message={error} />;
  if (!data) return <Loading label="Encendiendo los reflectores…" />;

  const current: AwardResult | undefined = results[pos.award];
  const step = stepName(pos.step);
  const sceneKey = onMap ? "map" : final ? "final" : `${pos.award}-${pos.step}`;
  const intensity = step === "reveal" ? 2.2 : step === "drumroll" ? 1.6 : 1;

  return (
    <div
      className={`fixed inset-0 overflow-hidden bg-ink text-ivory select-none ${cursorHidden ? "hide-cursor" : ""}`}
      onClick={started ? next : undefined}
    >
      <Backdrop intensity={intensity} />

      {!started ? (
        <StartScreen
          onStart={start}
          position={onMap ? "el mapa" : onRecap ? "el rewind" : final ? "la pantalla final" : `el premio ${pos.award + 1} de ${total}`}
          fresh={onMap && done.length === 0}
        />
      ) : (
        <>
          <AnimatePresence mode="wait" custom={pos.award}>
            {onMap ? (
              <MapScene
                key="map"
                results={results}
                people={data.candidates.map((c) => c.name)}
                done={done}
                from={trail.prev}
                onPick={(i) => go({ award: i, step: 0 })}
                onRecap={() => go({ award: RECAP, step: 0 })}
                onFinal={() => go({ award: total, step: 0 })}
              />
            ) : onRecap ? (
              <RecapScene key="recap" slides={recap} step={pos.step} />
            ) : final ? (
              <FinalScene key={sceneKey} results={results} />
            ) : current ? (
              <Scene
                key={sceneKey}
                result={current}
                index={pos.award}
                total={total}
                step={step}
                onAuto={next}
                onPick={(candidateId) => chooseWinner(current.award.id, candidateId)}
              />
            ) : null}
          </AnimatePresence>
          <Preloader
            results={results}
            award={pos.award}
            recapSlides={onMap ? recap.slice(0, 3) : onRecap ? recap.slice(pos.step + 1, pos.step + 5) : []}
          />
          {!final && !onMap && !onRecap && (
            <div className="pointer-events-none absolute right-[2vw] bottom-[1.5vh] text-[1.4vh] tracking-widest text-ivory/25">
              {pos.award + 1}/{total} · {pos.step + 1}/{STEPS.length}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Scene({
  result,
  index,
  total,
  step,
  onAuto,
  onPick,
}: {
  result: AwardResult;
  index: number;
  total: number;
  step: ReturnType<typeof stepName>;
  onAuto: () => void;
  onPick: (candidateId: string) => void;
}) {
  switch (step) {
    case "intro":
      return <IntroScene result={result} index={index} total={total} />;
    case "nominees":
      return <NomineesScene result={result} />;
    case "drumroll":
      return <DrumrollScene onDone={onAuto} />;
    case "reveal":
      return <RevealScene result={result} onPick={onPick} />;
    case "why":
      return <WhyScene result={result} />;
    case "description":
      return <DescriptionScene result={result} />;
  }
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

function StartScreen({ onStart, position, fresh }: { onStart: () => void; position: string; fresh: boolean }) {
  return (
    <div className="tv-safe absolute inset-0 flex flex-col items-center justify-center text-center">
      <motion.p
        className="text-[2.8vh] tracking-[0.6em] text-muted uppercase"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      >
        Edición 2026
      </motion.p>
      <motion.h1
        className="font-display text-[clamp(4rem,20vh,32rem)] leading-none italic"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.2 }}
      >
        <span className="text-gold text-gold-shine">Los Premios</span>
      </motion.h1>
      <div className="rule-gold my-[4vh] w-[30vw]" />
      <motion.button
        onClick={(e) => {
          e.stopPropagation();
          onStart();
        }}
        className="btn-gold rounded-full px-[4vw] py-[2.2vh] text-[clamp(1.25rem,4.5vh,7rem)] font-bold"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.97 }}
        animate={{ boxShadow: ["0 0 0vh rgba(233,196,106,0.4)", "0 0 6vh rgba(233,196,106,0.7)", "0 0 0vh rgba(233,196,106,0.4)"] }}
        transition={{ boxShadow: { duration: 2.4, repeat: Infinity } }}
      >
        Comenzar
      </motion.button>
      <p className="mt-[4vh] text-[2.2vh] text-ivory/50">
        {fresh ? "Arranca desde el principio." : `Retomamos desde ${position}.`} Pantalla completa y sonido al tocar.
      </p>
      <p className="mt-[1vh] text-[1.8vh] text-ivory/35">
        Mapa: clic en un lugar o 1–9 (0: rewind) · En un premio: Espacio / → / clic avanza, ← vuelve, M vuelve al mapa · F: pantalla completa
      </p>
    </div>
  );
}

/** Precarga fotos y medios del premio actual y el siguiente para que no haya cortes. */
function Preloader({
  results,
  award,
  recapSlides,
}: {
  results: AwardResult[];
  award: number;
  /** Lo que viene en el rewind. */
  recapSlides: RecapSlide[];
}) {
  const loaded = useRef(new Set<string>());
  const targets = [results[award], results[award + 1]].filter(Boolean) as AwardResult[];

  const images: string[] = [];
  const videos: string[] = [];
  recapSlides.forEach((s, i) => {
    if (!s.url) return;
    if (s.media_type === "image") images.push(s.url);
    // Los videos pesan: solo el que está por venir.
    else if (i === 0) videos.push(s.url);
  });
  for (const r of targets) {
    for (const t of r.firstRoundTally) if (t.candidate.photo_url) images.push(t.candidate.photo_url);
    for (const o of r.nominees) if (o.nomination?.media_type === "image") images.push(o.nomination.media_url);
    for (const v of r.reasons) {
      if (!v.media_url) continue;
      if (v.content_type === "image") images.push(v.media_url);
      if (v.content_type === "video") videos.push(v.media_url);
      if (v.content_type === "link") {
        const yt = youtubeId(v.media_url);
        if (yt) images.push(`https://i.ytimg.com/vi/${yt}/hqdefault.jpg`);
      }
    }
  }

  useEffect(() => {
    for (const src of images) {
      if (loaded.current.has(src)) continue;
      loaded.current.add(src);
      const img = new Image();
      img.decoding = "async";
      img.src = src;
    }
  });

  return (
    <div aria-hidden className="pointer-events-none absolute h-px w-px overflow-hidden opacity-0">
      {videos.map((src) => (
        <video key={src} src={src} preload="auto" muted playsInline />
      ))}
    </div>
  );
}
