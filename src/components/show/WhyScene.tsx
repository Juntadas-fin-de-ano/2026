"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { AwardResult } from "@/lib/results";
import type { Vote } from "@/lib/types";
import { driveId, linkKind, prettyHost, youtubeId } from "@/lib/media";
import * as sfx from "@/lib/sfx";
import { speak } from "@/lib/speech";
import { SceneWrap } from "./Scenes";

export function WhyScene({ result }: { result: AwardResult }) {
  const { reasons, winners } = result;
  // Sube sin parar; el módulo da el contenido. Así se sabe si ya se dio la vuelta completa.
  const [turn, setTurn] = useState(0);
  const names = winners.map((w) => w.name).join(" y ");
  const plural = winners.length > 1;

  const noReasons = reasons.length === 0 && winners.length > 0;
  useEffect(() => {
    sfx.whoosh(1);
    if (!noReasons) return;
    const t = setTimeout(() => sfx.boom(0.7), 1700);
    return () => clearTimeout(t);
  }, [noReasons]);

  const next = () => setTurn((x) => x + 1);

  if (winners.length === 0) {
    return (
      <SceneWrap>
        <h1 className="font-display text-[12vh] italic text-gold">Sin ganador, sin motivos</h1>
      </SceneWrap>
    );
  }

  if (reasons.length === 0) {
    return (
      <SceneWrap>
        <motion.div
          className="text-[16vh]"
          initial={{ scale: 0, rotate: 30 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 150, damping: 10 }}
        >
          🤷
        </motion.div>
        <motion.h1
          className="mt-[3vh] max-w-[85vw] font-display text-[clamp(3rem,13vh,22rem)] leading-[0.95] italic text-balance"
          initial={{ opacity: 0, y: "4vh" }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.8 }}
        >
          <span className="text-gold">{plural ? "Ganaron" : "Ganó"} porque sí.</span>
        </motion.h1>
        <motion.p
          className="mt-[3vh] font-display text-[clamp(2rem,8vh,12rem)] italic text-ivory"
          initial={{ opacity: 0, scale: 1.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 1.6, type: "spring", stiffness: 260, damping: 14 }}
        >
          Y punto.
        </motion.p>
      </SceneWrap>
    );
  }

  const i = turn % reasons.length;
  const v = reasons[i];

  return (
    <motion.div
      className="absolute inset-0"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.45 } }}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={`${v.id}-${turn}`}
          className="absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.7 }}
        >
          <ReasonItem vote={v} onEnd={next} single={reasons.length === 1} aloud={turn < reasons.length} />
        </motion.div>
      </AnimatePresence>

      {/* Encabezado fijo */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 bg-linear-to-b from-ink/90 via-ink/50 to-transparent px-[5vw] pt-[5vh] pb-[8vh]">
        <p className="font-display text-[clamp(1.5rem,5.5vh,9rem)] italic">
          <span className="text-ivory/80">¿Por qué {plural ? "ganaron" : "ganó"} </span>
          <span className="text-gold">{names}</span>
          <span className="text-ivory/80">?</span>
        </p>
      </div>

      {reasons.length > 1 && (
        <div className="absolute inset-x-0 bottom-[3.5vh] z-20 flex justify-center gap-[0.8vw]">
          {reasons.map((r, idx) => (
            <span
              key={r.id}
              className={`h-[1vh] rounded-full transition-all duration-500 ${
                idx === i ? "w-[3vw] bg-gold" : "w-[1vh] bg-ivory/30"
              }`}
            />
          ))}
        </div>
      )}
    </motion.div>
  );
}

function Byline({ vote }: { vote: Vote }) {
  return (
    <span>
      — {vote.voter_name?.trim() || "Anónimo"}
      {vote.featured && <span className="ml-[1vw] text-gold">★</span>}
    </span>
  );
}

/** Llama a onEnd después de ms, salvo que sea el único elemento (entonces se queda). */
function useTimer(ms: number, onEnd: () => void, single: boolean) {
  const ref = useRef(onEnd);
  useEffect(() => {
    ref.current = onEnd;
  }, [onEnd]);
  useEffect(() => {
    if (single) return;
    const t = setTimeout(() => ref.current(), ms);
    return () => clearTimeout(t);
  }, [ms, single]);
}

function ReasonItem({
  vote,
  onEnd,
  single,
  aloud,
}: {
  vote: Vote;
  onEnd: () => void;
  single: boolean;
  /** Leer la frase en voz alta (solo en la primera vuelta, para no repetirla sin fin). */
  aloud: boolean;
}) {
  switch (vote.content_type) {
    case "text":
      return <QuoteItem vote={vote} onEnd={onEnd} single={single} aloud={aloud} />;
    case "image":
      if (vote.nomination_id) return <StickerItem vote={vote} onEnd={onEnd} single={single} />;
      return <ImageItem vote={vote} onEnd={onEnd} single={single} />;
    case "video":
      return <VideoItem vote={vote} onEnd={onEnd} />;
    case "link":
      return <LinkItem vote={vote} onEnd={onEnd} single={single} />;
    default:
      return null;
  }
}

function QuoteItem({
  vote,
  onEnd,
  single,
  aloud,
}: {
  vote: Vote;
  onEnd: () => void;
  single: boolean;
  aloud: boolean;
}) {
  const text = vote.text ?? "";
  const readingMs = Math.min(16000, 5500 + text.length * 70);
  // Mientras habla se espera a que termine (con un tope por si el navegador nunca avisa).
  const [ms, setMs] = useState(aloud ? 60_000 : readingMs);
  useTimer(ms, onEnd, single);

  useEffect(() => {
    if (!aloud) return;
    const t0 = Date.now();
    let stop = () => {};
    // Espera a que la frase termine de aparecer.
    const t = setTimeout(() => {
      stop = speak(text, () => setMs(Math.max(2500, readingMs - (Date.now() - t0))));
    }, 1200);
    return () => {
      clearTimeout(t);
      stop();
    };
  }, [aloud, text, readingMs]);

  const size = text.length > 180 ? "6vh" : text.length > 90 ? "8vh" : "11vh";
  return (
    <div className="tv-safe flex h-full flex-col items-center justify-center pt-[14vh]">
      <div className="relative max-w-[80vw]">
        <span className="absolute -top-[10vh] -left-[5vw] font-display text-[32vh] leading-none text-gold/25 select-none">
          “
        </span>
        <motion.blockquote
          className="relative font-display leading-[1.08] italic text-ivory text-balance"
          style={{ fontSize: `clamp(2rem, ${size}, 18rem)` }}
          initial={{ opacity: 0, y: "3vh", filter: "blur(1vh)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0vh)" }}
          transition={{ duration: 1, ease: "easeOut" }}
        >
          {text}
        </motion.blockquote>
        <motion.div
          className="mt-[5vh] text-right text-[clamp(1rem,4vh,7rem)] font-semibold text-gold"
          initial={{ opacity: 0, x: "3vw" }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.8 }}
        >
          <Byline vote={vote} />
        </motion.div>
      </div>
    </div>
  );
}

function Caption({ vote }: { vote: Vote }) {
  return (
    <div className="absolute right-[5vw] bottom-[7vh] z-10 rounded-full bg-ink/70 px-[2vw] py-[1vh] text-[clamp(1rem,3.4vh,6rem)] font-semibold text-gold backdrop-blur-md">
      <Byline vote={vote} />
    </div>
  );
}

function ImageItem({ vote, onEnd, single }: { vote: Vote; onEnd: () => void; single: boolean }) {
  useTimer(7500, onEnd, single);
  const src = vote.media_url!;
  return (
    <div className="absolute inset-0 overflow-hidden bg-ink">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-3xl" />
      <motion.img
        src={src}
        alt=""
        className="absolute inset-0 h-full w-full object-contain"
        initial={{ scale: 1, x: "-1.5%", y: "1%" }}
        animate={{ scale: 1.14, x: "1.5%", y: "-1%" }}
        transition={{ duration: single ? 20 : 8, ease: "linear" }}
      />
      <Caption vote={vote} />
    </div>
  );
}

/** El sticker ganador: entero, centrado y sin estirar de más. */
function StickerItem({ vote, onEnd, single }: { vote: Vote; onEnd: () => void; single: boolean }) {
  useTimer(7500, onEnd, single);
  return (
    <div className="tv-safe flex h-full flex-col items-center justify-center pt-[16vh]">
      <motion.img
        src={vote.media_url!}
        alt=""
        className="h-[58vh] max-w-[85vw] object-contain drop-shadow-[0_0_6vh_rgba(233,196,106,0.35)]"
        initial={{ scale: 0, rotate: -25 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 140, damping: 11, delay: 0.3 }}
      />
      <Caption vote={vote} />
    </div>
  );
}

function VideoItem({ vote, onEnd }: { vote: Vote; onEnd: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const endRef = useRef(onEnd);
  useEffect(() => {
    endRef.current = onEnd;
  }, [onEnd]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.muted = false;
    el.play().catch(() => {
      // Si el navegador no deja con sonido, al menos que se vea.
      el.muted = true;
      el.play().catch(() => {});
    });
    const t = setTimeout(() => endRef.current(), 120_000);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="absolute inset-0 bg-black">
      <video
        ref={ref}
        src={vote.media_url!}
        playsInline
        autoPlay
        preload="auto"
        className="h-full w-full object-contain"
        onEnded={() => endRef.current()}
        onError={() => setTimeout(() => endRef.current(), 1500)}
      />
      <Caption vote={vote} />
    </div>
  );
}

function YouTubeEmbed({ id, onEnd }: { id: string; onEnd: () => void }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const endRef = useRef(onEnd);
  useEffect(() => {
    endRef.current = onEnd;
  }, [onEnd]);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (typeof e.origin !== "string" || !e.origin.includes("youtube")) return;
      try {
        const data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        if (data?.event === "onStateChange" && data.info === 0) endRef.current();
        if (data?.event === "infoDelivery" && data.info?.playerState === 0) endRef.current();
      } catch {}
    };
    window.addEventListener("message", onMsg);
    const t = setTimeout(() => endRef.current(), 180_000);
    return () => {
      window.removeEventListener("message", onMsg);
      clearTimeout(t);
    };
  }, []);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const src = `https://www.youtube.com/embed/${id}?autoplay=1&rel=0&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(origin)}`;

  return (
    <iframe
      ref={iframeRef}
      src={src}
      title="YouTube"
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      className="h-full w-full"
      onLoad={() => {
        iframeRef.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1 }), "*");
      }}
    />
  );
}

function LinkItem({ vote, onEnd, single }: { vote: Vote; onEnd: () => void; single: boolean }) {
  const url = vote.media_url!;
  const kind = linkKind(url);
  const yt = youtubeId(url);
  const drive = driveId(url);
  // Para YouTube el fin lo detecta el embed; Drive no avisa, así que timer.
  const fallbackMs = kind === "drive" ? 45000 : kind === "youtube" ? 0 : 9000;
  useTimer(fallbackMs || 10 ** 9, onEnd, single || kind === "youtube");

  if (yt || drive) {
    return (
      <div className="tv-safe absolute inset-0 flex items-center justify-center bg-black pt-[14vh]">
        <div className="aspect-video h-full max-w-full overflow-hidden rounded-[1.5vh] shadow-[0_0_0_0.3vh_rgba(233,196,106,0.4)]">
          {yt ? (
            <YouTubeEmbed id={yt} onEnd={onEnd} />
          ) : (
            <iframe
              src={`https://drive.google.com/file/d/${drive}/preview`}
              title="Drive"
              allow="autoplay; fullscreen"
              className="h-full w-full"
            />
          )}
        </div>
        <Caption vote={vote} />
      </div>
    );
  }

  return (
    <div className="tv-safe flex h-full flex-col items-center justify-center pt-[12vh]">
      <div className="text-[14vh]">{kind === "instagram" ? "📸" : "🔗"}</div>
      <div className="mt-[3vh] font-display text-[9vh] italic text-gold">{prettyHost(url)}</div>
      <div className="mt-[2vh] max-w-[80vw] text-[3vh] break-all text-ivory/60">{url}</div>
      <div className="mt-[5vh] text-[4vh] font-semibold text-gold">
        <Byline vote={vote} />
      </div>
    </div>
  );
}
