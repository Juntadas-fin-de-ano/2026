"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { Option } from "@/lib/results";
import type { Nomination } from "@/lib/types";
import * as sfx from "@/lib/sfx";

/** Los nominados de Video y Sticker del año: todos a la vista, y el foco pasa de uno en uno. */
export function NominatedScene({ nominees }: { nominees: Option[] }) {
  const [active, setActive] = useState(-1);
  const n = nominees.length;
  const hasVideo = nominees.some((o) => o.nomination?.media_type === "video");

  useEffect(() => {
    sfx.whoosh(1);
    let i = -1;
    let interval: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(
      () => {
        const step = () => {
          i = (i + 1) % n;
          setActive(i);
          sfx.tick(0.8 + (i % 3) * 0.12);
        };
        step();
        interval = setInterval(step, hasVideo ? 3500 : 1800);
      },
      1500 + n * 100,
    );
    return () => {
      clearTimeout(start);
      if (interval) clearInterval(interval);
    };
  }, [n, hasVideo]);

  const rows = n <= 5 ? 1 : n <= 12 ? 2 : 3;
  const cols = Math.ceil(n / rows);
  // Lado de cada tarjeta: lo que entra a lo alto o a lo ancho, lo que sea menor.
  const size = `min(${[48, 27, 16][rows - 1]}vh, ${(86 / cols).toFixed(2)}vw)`;

  return (
    <motion.div
      className="tv-safe absolute inset-0 flex flex-col items-center text-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.6 } }}
      exit={{ opacity: 0, transition: { duration: 0.45 } }}
    >
      <motion.h1
        className="font-display text-[clamp(2.5rem,9vh,15rem)] leading-[1.15] italic"
        initial={{ opacity: 0, y: "-4vh" }}
        animate={{ opacity: 1, y: "0vh" }}
        transition={{ duration: 0.9 }}
      >
        <span className="text-gold px-[0.1em]">Los nominados son…</span>
      </motion.h1>
      <div
        className="grid flex-1 content-center gap-x-[1.2vw] gap-y-[2vh]"
        style={{ gridTemplateColumns: `repeat(${cols * 2}, calc((${size} - 1.2vw) / 2))` }}
      >
        {nominees.map((o, i) => {
          const isActive = i === active;
          // La última fila, si está incompleta, va centrada (la grilla tiene media tarjeta por columna).
          const inLastRow = i >= cols * (rows - 1);
          const missing = cols * rows - n;
          const start = inLastRow && i === cols * (rows - 1) ? missing + 1 : undefined;
          return (
            <motion.div
              key={o.id}
              className="flex flex-col items-center"
              style={{ gridColumn: start ? `${start} / span 2` : "span 2" }}
              initial={{ opacity: 0, y: "8vh" }}
              animate={{ opacity: 1, y: "0vh" }}
              transition={{ delay: 0.5 + i * 0.1, type: "spring", stiffness: 90, damping: 14 }}
            >
              <motion.div
                className="relative aspect-square w-full overflow-hidden rounded-[2vh] bg-coal"
                animate={{
                  scale: isActive ? 1.08 : active === -1 ? 1 : 0.94,
                  opacity: isActive || active === -1 ? 1 : 0.45,
                  boxShadow: isActive
                    ? "0 0 0 0.4vh #e9c46a, 0 0 8vh 1vh rgba(233,196,106,0.55)"
                    : "0 0 0 0.15vh rgba(233,196,106,0.35), 0 0 0vh 0vh rgba(233,196,106,0)",
                }}
                transition={{ type: "spring", stiffness: 120, damping: 18 }}
              >
                {o.nomination && <Media nomination={o.nomination} playing={isActive} />}
              </motion.div>
              <motion.div
                className="mt-[3vh] max-w-full truncate font-semibold"
                style={{ fontSize: rows === 1 ? "3.6vh" : rows === 2 ? "2.8vh" : "2vh" }}
                animate={{ color: isActive ? "#fbe7a8" : "rgba(246,238,219,0.7)" }}
              >
                {o.candidate.name}
              </motion.div>
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}

/** Los videos van mudos acá: el ganador se ve entero y con sonido en "¿Por qué ganó?". */
function Media({ nomination: n, playing }: { nomination: Nomination; playing: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (playing) v.play().catch(() => {});
    else v.pause();
  }, [playing]);

  if (n.media_type === "video") {
    return (
      <video
        ref={ref}
        src={`${n.media_url}#t=0.1`}
        muted
        loop
        playsInline
        preload="auto"
        className="h-full w-full bg-black object-contain"
      />
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={n.media_url} alt="" className="h-full w-full object-contain p-[1vh]" />;
}
