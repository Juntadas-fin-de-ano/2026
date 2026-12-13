"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useIsPresent } from "framer-motion";
import { MONTHS, type RecapSlide } from "@/lib/recap";
import * as sfx from "@/lib/sfx";
import { speak } from "@/lib/speech";

/** Distancia entre meses en la línea (en vw): el anterior y el siguiente quedan cerca de los bordes. */
const GAP = 39;
const EASE = [0.3, 0.8, 0.2, 1] as const;

/** El rewind del año: una foto o video por vez y abajo una línea de tiempo de punta a punta. */
export function RecapScene({ slides, step }: { slides: RecapSlide[]; step: number }) {
  const slide = slides[Math.min(step, slides.length - 1)];
  const month = slide?.month;

  // Hacia dónde se movió (para que la foto entre del lado correcto). Estado derivado durante el render.
  const [trail, setTrail] = useState({ step, dir: 1 });
  if (trail.step !== step) setTrail({ step, dir: step > trail.step ? 1 : -1 });

  useEffect(() => {
    sfx.whoosh(0.9);
  }, [month]);

  // La descripción se lee en voz alta cuando la foto ya entró; al pasar de foto se corta.
  const caption = slide?.caption;
  const [readStep, setReadStep] = useState<number | null>(null);
  useEffect(() => {
    if (!caption) return;
    let stop: (() => void) | undefined;
    const done = () => setReadStep(step);
    const t = setTimeout(() => {
      stop = speak(caption, done);
    }, 700);
    // Por si el navegador nunca avisa que terminó de leer.
    const limit = setTimeout(done, 3000 + caption.length * 110);
    return () => {
      setReadStep(null);
      clearTimeout(t);
      clearTimeout(limit);
      stop?.();
    };
  }, [step, caption]);

  if (!slide) return null;
  const months = [...new Set(slides.map((s) => s.month))];
  const current = months.indexOf(slide.month);

  return (
    <motion.div
      className="absolute inset-0 overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.6 } }}
      exit={{ opacity: 0, transition: { duration: 0.45 } }}
    >
      {/* Foto */}
      <div className="absolute inset-x-[5vw] top-[5vh] h-[65vh]">
        <AnimatePresence custom={trail.dir}>
          <motion.div
            key={step}
            custom={trail.dir}
            variants={{
              enter: (d: number) => ({ opacity: 0, x: `${d * 18}vw`, scale: 0.94 }),
              show: { opacity: 1, x: "0vw", scale: 1 },
              leave: (d: number) => ({ opacity: 0, x: `${d * -18}vw`, scale: 0.94 }),
            }}
            initial="enter"
            animate="show"
            exit="leave"
            transition={{ duration: 0.7, ease: EASE }}
            className="absolute inset-0 flex flex-col items-center justify-center gap-[2vh]"
          >
            {slide.url && slide.media_type === "video" ? (
              <RecapVideo src={slide.url} quiet={!!caption && readStep !== step} />
            ) : slide.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={slide.url}
                alt=""
                className="min-h-0 max-w-full flex-1 rounded-[1.2vh] object-contain"
                style={{ filter: "drop-shadow(0 0 0.25vh #e9c46a) drop-shadow(0 2vh 4vh rgba(0,0,0,0.7))" }}
              />
            ) : (
              <div className="gold-border flex aspect-[3/2] h-full flex-col items-center justify-center rounded-[2vh] text-muted">
                <span className="text-[12vh]">📷</span>
                <span className="text-[3vh]">
                  {MONTHS[slide.month - 1]}, foto {slide.index + 1}
                </span>
              </div>
            )}
            {slide.caption && (
              <p className="max-w-[80vw] shrink-0 text-center text-[3.2vh] leading-[1.3] text-balance break-words text-ivory">
                {slide.caption}
              </p>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Línea de tiempo */}
      <div className="absolute inset-x-0 top-[79vh] h-0">
        <motion.div
          className="absolute inset-x-0 h-[0.4vh] -translate-y-1/2 bg-[linear-gradient(90deg,#a8792a,#f4d98c_50%,rgba(168,121,42,0.35)_56%,rgba(168,121,42,0.35))]"
          style={{ originX: 0 }}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 1.2, ease: EASE }}
        />
        {months.map((m, i) => {
          const d = i - current;
          // Se ven solo el anterior, el actual y el siguiente; los demás esperan invisibles fuera de la pantalla.
          if (Math.abs(d) > 2) return null;
          const active = d === 0;
          return (
            <motion.div
              key={m}
              className="absolute left-1/2 flex w-0 justify-center"
              initial={false}
              animate={{ x: `${d * GAP}vw`, opacity: active ? 1 : Math.abs(d) === 1 ? 0.55 : 0 }}
              transition={{ duration: 0.9, ease: EASE }}
            >
              <motion.span
                className="absolute top-0 h-[2.6vh] w-[2.6vh] rounded-full border-[0.35vh] border-gold"
                style={{ x: "0%", y: "-50%" }}
                initial={false}
                animate={{
                  scale: active ? 1.25 : 0.75,
                  backgroundColor: d <= 0 ? "#e9c46a" : "#0b0906",
                  boxShadow: active ? "0 0 4vh rgba(233,196,106,0.9)" : "0 0 0vh rgba(233,196,106,0)",
                }}
                transition={{ duration: 0.9, ease: EASE }}
              />
              <motion.span
                className="absolute top-[3vh] font-display text-[9vh] leading-[1.15] whitespace-nowrap italic"
                style={{ originY: 0 }}
                initial={false}
                animate={{ scale: active ? 1 : 0.45 }}
                transition={{ duration: 0.9, ease: EASE }}
              >
                <span className={active ? "text-gold text-gold-shine px-[0.1em]" : "text-ivory"}>{MONTHS[m - 1]}</span>
              </motion.span>
            </motion.div>
          );
        })}
        {/* Cuántas fotos tiene el mes y por cuál va */}
        <div className="absolute inset-x-0 top-[15.5vh] flex justify-center gap-[1vh]">
          {Array.from({ length: slide.count }, (_, i) => (
            <span
              key={i}
              className={`h-[0.7vh] rounded-full transition-all duration-500 ${
                i === slide.index ? "w-[4vh] bg-gold" : i < slide.index ? "w-[1.6vh] bg-gold/60" : "w-[1.6vh] bg-gold/25"
              }`}
            />
          ))}
        </div>
      </div>
    </motion.div>
  );
}

/** Se reproduce una vez, con sonido (bajito mientras se lee la descripción), y queda en el último cuadro. */
function RecapVideo({ src, quiet }: { src: string; quiet: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const present = useIsPresent();

  useEffect(() => {
    if (ref.current) ref.current.volume = quiet ? 0.12 : 1;
  }, [quiet]);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (!present) {
      v.pause();
      return;
    }
    v.play().catch((e: unknown) => {
      // Sin permiso para el sonido: al menos que se vea.
      if (!(e instanceof DOMException) || e.name !== "NotAllowedError") return;
      v.muted = true;
      v.play().catch(() => {});
    });
    return () => v.pause();
  }, [present]);

  return (
    <video
      ref={ref}
      src={src}
      playsInline
      preload="auto"
      className="min-h-0 max-w-full flex-1 rounded-[1.2vh] object-contain"
      style={{ filter: "drop-shadow(0 2vh 4vh rgba(0,0,0,0.7))" }}
    />
  );
}
