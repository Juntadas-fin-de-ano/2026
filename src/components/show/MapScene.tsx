"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { motion, useIsPresent, usePresenceData } from "framer-motion";
import type { AwardResult } from "@/lib/results";
import * as sfx from "@/lib/sfx";

/**
 * La Isla de los Premios: una escena 3D (atardecer, mar, bosque y un edificio por premio).
 * Tocar un lugar hace volar la cámara hacia él y arranca ese premio.
 */

interface Slot {
  icon: string;
  place: string;
}

// Un lugar temático por premio, en el orden de los premios.
const SLOTS: Slot[] = [
  { icon: "♨️", place: "Termas Tibias" },
  { icon: "🏡", place: "Casita del Mimo" },
  { icon: "🎭", place: "Teatro de la Isla" },
  { icon: "🏰", place: "Castillo de la Patrona" },
  { icon: "🗼", place: "Mirador Porteño" },
  { icon: "🏛️", place: "Archivo Histórico" },
  { icon: "🎩", place: "Salón del Rabino" },
  { icon: "🎬", place: "Cine Central" },
];

/** Nombre e ícono del lugar del premio i (también lo usa el control remoto). */
export function slotFor(i: number): Slot {
  return SLOTS[i] ?? { icon: "📍", place: "Rincón secreto" };
}

// three.js pesa: se carga solo en la tele y solo cuando hace falta.
const Island3D = dynamic(() => import("./Island3D"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 bg-[linear-gradient(#f3b583,#c9765a_45%,#1d3b55)]" />,
});

export function MapScene({
  results,
  done,
  from,
  onPick,
  onFinal,
}: {
  results: AwardResult[];
  done: string[];
  /** Premio del que se viene (para volar de vuelta desde ahí), o null. */
  from: number | null;
  onPick: (i: number) => void;
  onFinal: () => void;
}) {
  const total = results.length;
  const doneCount = results.filter((r) => done.includes(r.award.id)).length;
  const allDone = total > 0 && doneCount === total;
  // Al salir, AnimatePresence pasa como dato el premio elegido: la cámara vuela hacia ahí.
  const isPresent = useIsPresent();
  const target = usePresenceData() as number | undefined;
  const leavingTo = isPresent ? null : (target ?? null);

  useEffect(() => {
    sfx.shimmer();
  }, []);
  useEffect(() => {
    if (leavingTo != null) sfx.whoosh(1.2);
  }, [leavingTo]);

  return (
    <motion.div
      className="absolute inset-0 overflow-hidden bg-black"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.8 } }}
      // Espera el vuelo de la cámara y recién al final se funde.
      exit={{ opacity: 0, transition: { duration: 0.35, delay: 1.0 } }}
    >
      <Island3D results={results} done={done} from={from} leavingTo={leavingTo} onPick={onPick} />

      <motion.div
        className="pointer-events-none absolute top-[3vh] left-1/2 -translate-x-1/2 text-center"
        initial={{ y: "-3vh", opacity: 0 }}
        animate={{ y: 0, opacity: leavingTo == null ? 1 : 0 }}
        transition={{ delay: leavingTo == null ? 0.8 : 0, duration: 0.6 }}
      >
        <div className="font-display text-[clamp(2rem,7vh,10rem)] leading-none italic drop-shadow-[0_0.5vh_1.5vh_rgba(0,0,0,0.65)]">
          <span className="text-gold text-gold-shine">Isla de los Premios</span>
        </div>
        <div className="mt-[0.8vh] text-[clamp(0.8rem,2.2vh,3rem)] font-semibold tracking-[0.35em] text-ivory uppercase drop-shadow-[0_0.3vh_0.8vh_rgba(0,0,0,0.9)]">
          {allDone ? "¡Se entregaron todos!" : `Elegí un lugar · ${doneCount}/${total} entregados`}
        </div>
      </motion.div>

      {allDone && leavingTo == null && (
        <motion.button
          onClick={(e) => {
            e.stopPropagation();
            onFinal();
          }}
          className="btn-gold absolute bottom-[5vh] left-1/2 -translate-x-1/2 rounded-full px-[4vw] py-[2vh] text-[clamp(1.2rem,4vh,6rem)] font-bold"
          initial={{ scale: 0, opacity: 0 }}
          animate={{
            scale: 1,
            opacity: 1,
            boxShadow: ["0 0 0 rgba(233,196,106,0.4)", "0 0 6vh rgba(233,196,106,0.8)", "0 0 0 rgba(233,196,106,0.4)"],
          }}
          transition={{ delay: 1.5, type: "spring", boxShadow: { duration: 2.2, repeat: Infinity } }}
          whileHover={{ scale: 1.06 }}
        >
          🏆 La gran final
        </motion.button>
      )}
    </motion.div>
  );
}
