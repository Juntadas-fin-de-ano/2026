"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useShowState } from "@/lib/useShowState";
import { computeAll } from "@/lib/results";
import { STEPS, STEP_LABELS, isFinal, nextPos, prevPos, skipEmptyDescriptions, stepName } from "@/lib/showFlow";
import { Avatar } from "@/components/shared/Avatar";
import { ErrorScreen, Loading } from "@/components/shared/Screens";

const SPOILER_KEY = "premios2026-spoilers";

export function ControlApp({ adminKey }: { adminKey: string }) {
  const { data, error, pos, go, reload } = useShowState(adminKey);
  // En el server se muestra "Cargando…", así que leer localStorage acá no rompe la hidratación.
  const [spoilers, setSpoilers] = useState(
    () => typeof window === "undefined" || localStorage.getItem(SPOILER_KEY) !== "off",
  );
  const [showJump, setShowJump] = useState(false);
  const toggleSpoilers = () => {
    const v = !spoilers;
    setSpoilers(v);
    localStorage.setItem(SPOILER_KEY, v ? "on" : "off");
  };

  const results = useMemo(
    () => (data ? computeAll(data) : []),
    [data],
  );

  if (error && !data) return <ErrorScreen message={error} />;
  if (!data) return <Loading />;

  const total = results.length;
  const final = isFinal(pos, total);
  const r = results[pos.award];
  const step = stepName(pos.step);
  const skip = skipEmptyDescriptions(results.map((x) => x.award));
  const upcoming = nextPos(pos, total, skip);
  const upcomingLabel = isFinal(upcoming, total)
    ? "Pantalla final de ganadores"
    : upcoming.award !== pos.award
      ? `Premio ${upcoming.award + 1}: ${results[upcoming.award]?.award.title}`
      : STEP_LABELS[stepName(upcoming.step)];

  const vibrate = () => navigator.vibrate?.(15);

  return (
    <div className="gala-bg flex h-dvh flex-col overflow-hidden">
      <header className="safe-top shrink-0 px-4 pb-2">
        <div className="mx-auto flex max-w-lg items-center justify-between">
          <span className="font-display text-xl italic text-gold">Control remoto</span>
          <div className="flex gap-2">
            <button onClick={reload} className="min-h-11 rounded-full border border-gold/25 px-3 text-sm">
              ↻
            </button>
            <button
              onClick={toggleSpoilers}
              className={`min-h-11 rounded-full px-3 text-sm font-semibold ${spoilers ? "border border-gold/40 text-gold" : "bg-smoke text-muted"}`}
            >
              {spoilers ? "👁 Spoilers" : "🙈 Sin spoilers"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-lg flex-1 overflow-y-auto px-4">
        <div className="gold-border rounded-3xl p-4">
          {final ? (
            <>
              <div className="text-xs tracking-[0.25em] text-muted uppercase">Final</div>
              <div className="font-display text-3xl italic text-gold">Los ganadores 🏆</div>
            </>
          ) : (
            r && (
              <>
                <div className="text-xs tracking-[0.25em] text-muted uppercase">
                  Premio {pos.award + 1} de {total}
                </div>
                <div className="mt-1 font-display text-3xl leading-tight italic text-gold">
                  {r.award.emoji} {r.award.title}
                </div>
                <div className="mt-4 flex gap-1">
                  {STEPS.map((s, i) => (
                    <div
                      key={s}
                      className={`h-1.5 flex-1 rounded-full ${i < pos.step ? "bg-gold/60" : i === pos.step ? "bg-gold" : "bg-smoke"}`}
                    />
                  ))}
                </div>
                <div className="mt-2 text-lg font-semibold">
                  {pos.step + 1}. {STEP_LABELS[step]}
                </div>
              </>
            )
          )}
          <div className="mt-1 text-sm text-muted">Lo próximo: {upcomingLabel}</div>
        </div>

        {!final && r && spoilers && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mt-3 rounded-3xl border border-wine/70 bg-wine/20 p-4"
          >
            <div className="mb-2 text-xs tracking-[0.25em] text-red-200/80 uppercase">
              Solo para vos · {r.isTie ? "Empate" : "Gana"}
              {r.round === 2 && " · en segunda vuelta"}
            </div>
            {r.winners.length === 0 ? (
              <div className="text-muted">Nadie votó este premio.</div>
            ) : (
              <div className="flex flex-wrap gap-3">
                {r.winners.map((w) => (
                  <div key={w.id} className="flex items-center gap-2">
                    <div className="h-12 w-12 overflow-hidden rounded-full">
                      <Avatar candidate={w} textClass="text-lg" />
                    </div>
                    <div>
                      <div className="font-semibold text-gold">{w.name}</div>
                      <div className="text-xs text-muted">
                        {r.tally[0]?.count} de {r.total} votos{r.round === 2 && " (2ª vuelta)"}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-2 text-xs text-muted">
              {r.reasons.length} {r.reasons.length === 1 ? "contenido" : "contenidos"} para “¿Por qué ganó?”
            </div>
          </motion.div>
        )}

        <button
          onClick={() => setShowJump(!showJump)}
          className="mt-3 min-h-11 w-full rounded-full border border-gold/20 text-sm text-ivory/70"
        >
          {showJump ? "Cerrar" : "Saltar a un premio…"}
        </button>
        {showJump && (
          <ul className="mt-2 space-y-1.5 pb-4">
            {results.map((x, i) => (
              <li key={x.award.id}>
                <button
                  onClick={() => {
                    go({ award: i, step: 0 });
                    setShowJump(false);
                  }}
                  className={`min-h-12 w-full rounded-2xl px-4 text-left ${i === pos.award ? "bg-gold/20 text-gold" : "bg-smoke/70"}`}
                >
                  {i + 1}. {x.award.emoji} {x.award.title}
                </button>
              </li>
            ))}
            <li>
              <button
                onClick={() => {
                  go({ award: total, step: 0 });
                  setShowJump(false);
                }}
                className="min-h-12 w-full rounded-2xl bg-smoke/70 px-4 text-left"
              >
                🏆 Pantalla final
              </button>
            </li>
          </ul>
        )}
      </main>

      <footer className="safe-bottom shrink-0 px-4 pt-3">
        <div className="mx-auto grid max-w-lg grid-cols-2 gap-3">
          <button
            onClick={() => {
              vibrate();
              go(prevPos(pos, total, skip));
            }}
            className="min-h-16 rounded-3xl border border-gold/30 bg-smoke/70 text-lg font-semibold active:scale-95"
          >
            ← Anterior
          </button>
          <button
            disabled={final}
            onClick={() => {
              vibrate();
              go({ award: pos.award, step: 0 });
            }}
            className="min-h-16 rounded-3xl border border-gold/30 bg-smoke/70 text-lg font-semibold active:scale-95 disabled:opacity-40"
          >
            ⟲ Reiniciar premio
          </button>
          <button
            disabled={final}
            onClick={() => {
              vibrate();
              go(nextPos(pos, total, skip));
            }}
            className="btn-gold col-span-2 min-h-28 rounded-3xl text-3xl font-bold active:scale-[0.98]"
          >
            Siguiente →
          </button>
        </div>
      </footer>
    </div>
  );
}
