"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import type { Candidate } from "@/lib/types";
import { Avatar } from "@/components/shared/Avatar";

/** Grilla "¿Quién sos?" con los nombres; los que ya votaron quedan deshabilitados. */
export function NamePicker({
  name,
  onName,
  voters,
  candidates,
  doneLabel = "Ya votó ✓",
}: {
  name: string;
  onName: (s: string) => void;
  voters: string[];
  candidates: Candidate[];
  doneLabel?: string;
}) {
  return (
    <>
      <span className="mb-3 block text-center font-display text-2xl italic text-gold">¿Quién sos?</span>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {candidates.map((c) => {
          const selected = c.name === name;
          const done = voters.includes(c.name);
          return (
            <motion.button
              key={c.id}
              type="button"
              disabled={done}
              whileTap={done ? undefined : { scale: 0.95 }}
              onClick={() => onName(c.name)}
              aria-pressed={selected}
              className={`flex min-h-14 items-center gap-2 rounded-2xl p-2 text-left transition disabled:opacity-40 ${
                selected
                  ? "bg-gold/15 shadow-[0_0_0_2px_var(--color-gold)]"
                  : "bg-ink/60 shadow-[0_0_0_1px_rgba(233,196,106,0.25)]"
              }`}
            >
              <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full">
                <Avatar candidate={c} textClass="text-sm" />
              </span>
              <span className="min-w-0">
                <span className={`block truncate font-semibold ${selected ? "text-gold" : "text-ivory/85"}`}>
                  {c.name}
                </span>
                {done && <span className="block text-[11px] text-muted">{doneLabel}</span>}
              </span>
            </motion.button>
          );
        })}
      </div>
    </>
  );
}

export function Closed() {
  return (
    <main className="gala-bg grain flex min-h-dvh flex-col items-center justify-center p-8 text-center">
      <div className="text-7xl">🔒</div>
      <h1 className="mt-6 font-display text-[clamp(2.5rem,12vw,4.5rem)] leading-none italic text-gold">
        La votación está cerrada
      </h1>
      <div className="rule-gold my-6 w-40" />
      <p className="max-w-sm text-lg text-ivory/80">
        Escripaio está analizando las urnas. Ahora queda esperar a que termine y a que el Pelado consiga novia.
      </p>
    </main>
  );
}

export function Sent({ name, runoff = false }: { name: string; runoff?: boolean }) {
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
        {runoff ? "⚔️" : "🗳️"}
      </motion.div>
      <h1 className="mt-6 font-display text-[clamp(2.75rem,13vw,5rem)] leading-none italic text-gold">
        {runoff ? "¡Desempate adentro!" : "¡Votos adentro!"}
      </h1>
      <div className="rule-gold my-6 w-40" />
      <p className="max-w-sm text-lg text-ivory/85">
        {name.trim() ? `Gracias, ${name.trim()}. ` : "Gracias. "}
        {runoff
          ? "Ya definiste el balotaje. Ahora sí, a esperar la gala. 🥂"
          : "Tu voto es secreto (más o menos). Nos vemos en la gala. 🥂"}
      </p>
    </main>
  );
}
