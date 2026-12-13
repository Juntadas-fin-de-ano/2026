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
  { icon: "♨️", place: "Las Termas" },
  { icon: "🎪", place: "El Circo" },
  { icon: "🎭", place: "El Teatro" },
  { icon: "🐕", place: "La Jaula" },
  { icon: "🗼", place: "El Mirador" },
  { icon: "📚", place: "La Biblioteca" },
  { icon: "🏦", place: "El Banco" },
  { icon: "🎬", place: "El Cine" },
  { icon: "📱", place: "El Celular" },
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
  people,
  done,
  from,
  onPick,
  onRecap,
  onFinal,
}: {
  results: AwardResult[];
  /** Nombres de los que andan sueltos por la isla. */
  people: string[];
  done: string[];
  /** Premio del que se viene (para volar de vuelta desde ahí), o null. */
  from: number | null;
  onPick: (i: number) => void;
  /** Tocaron la fuente del medio. */
  onRecap: () => void;
  onFinal: () => void;
}) {
  const total = results.length;
  const allDone = total > 0 && results.every((r) => done.includes(r.award.id));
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
      // Que el toque en un lugar no llegue también al "clic = avanzar" de la pantalla (se salteaba el primer paso).
      onClick={(e) => e.stopPropagation()}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.8 } }}
      // Espera el vuelo de la cámara y recién al final se funde.
      exit={{ opacity: 0, transition: { duration: 0.35, delay: 1.0 } }}
    >
      <Island3D results={results} people={people} done={done} from={from} leavingTo={leavingTo} onPick={onPick} onRecap={onRecap} />

      {/* Oscurece un poco el cielo para que el título dorado se lea. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[24vh] bg-linear-to-b from-ink/85 via-ink/55 to-transparent" />
      <motion.h1
        className="pointer-events-none absolute inset-x-0 top-[3vh] z-20 text-center font-display text-[clamp(2rem,7vh,10rem)] leading-[1.15] italic drop-shadow-[0_0.5vh_1.5vh_rgba(0,0,0,0.65)]"
        initial={{ y: "-3vh", opacity: 0 }}
        animate={{ y: "0vh", opacity: leavingTo == null ? 1 : 0 }}
        transition={{ delay: leavingTo == null ? 0.8 : 0, duration: 0.6 }}
      >
        <span className="text-gold text-gold-shine px-[0.1em]">Juntada fin de año 2026</span>
      </motion.h1>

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
