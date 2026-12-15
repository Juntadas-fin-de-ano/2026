"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useShowState } from "@/lib/useShowState";
import { computeAll } from "@/lib/results";
import {
  MAP,
  RECAP,
  STEPS,
  STEP_LABELS,
  isFinal,
  isMap,
  isRecap,
  nextPos,
  prevPos,
  skipEmptyDescriptions,
  stepName,
} from "@/lib/showFlow";
import { MONTHS, type RecapSlide } from "@/lib/recap";
import { slotFor } from "@/components/show/MapScene";
import { Avatar } from "@/components/shared/Avatar";
import { ErrorScreen, Loading } from "@/components/shared/Screens";

const SPOILER_KEY = "premios2026-spoilers";

export function ControlApp({ adminKey }: { adminKey: string }) {
  const { data, error, recap, pos, go, reload } = useShowState(adminKey);
  // En el server se muestra "Cargando…", así que leer localStorage acá no rompe la hidratación.
  const [spoilers, setSpoilers] = useState(
    () => typeof window === "undefined" || localStorage.getItem(SPOILER_KEY) !== "off",
  );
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
  const upcoming = nextPos(pos, total, recap.length, skip);
  const onMap = isMap(pos);
  const onRecap = isRecap(pos);
  const slide = onRecap ? recap[pos.step] : undefined;
  const done = data.settings.show_done ?? [];
  const doneCount = results.filter((x) => done.includes(x.award.id)).length;
  const allDone = total > 0 && doneCount === total;
  const upcomingLabel = isMap(upcoming)
    ? "Volver al mapa"
    : isRecap(upcoming)
    ? slideLabel(recap[upcoming.step])
    : isFinal(upcoming, total)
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
        {onMap ? (
          <div className="pb-4">
            <div className="gold-border rounded-3xl p-4">
              <div className="text-xs tracking-[0.25em] text-muted uppercase">En la tele</div>
              <div className="font-display text-3xl italic text-gold">🗺️ El mapa de la isla</div>
              <div className="mt-1 text-sm text-muted">
                {doneCount}/{total} entregados · tocá un lugar para ir a ese premio
              </div>
            </div>
            <ul className="mt-3 space-y-2">
              {results.map((x, i) => {
                const isDone = done.includes(x.award.id);
                const slot = slotFor(i);
                return (
                  <li key={x.award.id}>
                    <button
                      onClick={() => {
                        vibrate();
                        go({ award: i, step: 0 });
                      }}
                      className={`flex min-h-16 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left active:scale-[0.98] ${
                        isDone ? "border border-gold/40 bg-gold/10" : "bg-smoke/70"
                      }`}
                    >
                      <span className="text-3xl">{slot.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs text-muted">{slot.place}</span>
                        <span className={`block truncate font-semibold ${isDone ? "text-gold" : ""}`}>
                          {x.award.emoji} {x.award.title}
                        </span>
                        {isDone && spoilers && x.winners.length > 0 && (
                          <span className="block text-xs text-gold-light">
                            🏆 {x.winners.map((w) => w.name).join(" & ")}
                          </span>
                        )}
                      </span>
                      {isDone && <span className="text-gold">✓</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
            <button
              onClick={() => {
                vibrate();
                go({ award: RECAP, step: 0 });
              }}
              className="mt-2 flex min-h-16 w-full items-center gap-3 rounded-2xl border border-gold/30 bg-smoke/70 px-3 py-2 text-left active:scale-[0.98]"
            >
              <span className="text-3xl">⛲</span>
              <span>
                <span className="block text-xs text-muted">La Fuente</span>
                <span className="block font-semibold">⏪ Rewind del año</span>
              </span>
            </button>
            <button
              onClick={() => {
                if (!allDone && !confirm("Todavía faltan premios. ¿Ir igual a la pantalla final?")) return;
                vibrate();
                go({ award: total, step: 0 });
              }}
              className={`mt-3 min-h-14 w-full rounded-full text-lg font-bold ${allDone ? "btn-gold" : "border border-gold/30"}`}
            >
              🏆 La gran final
            </button>
          </div>
        ) : (
        <>
        <div className="gold-border rounded-3xl p-4">
          {slide ? (
            <>
              <div className="text-xs tracking-[0.25em] text-muted uppercase">
                Rewind · {pos.step + 1} de {recap.length}
              </div>
              <div className="font-display text-3xl italic text-gold">{MONTHS[slide.month - 1]}</div>
              <div className="text-lg font-semibold">
                {slide.media_type === "video" ? "Video" : "Foto"} {slide.index + 1} de {slide.count}
              </div>
              {slide.url && slide.media_type === "video" && (
                <video
                  key={slide.url}
                  src={`${slide.url}#t=0.1`}
                  muted
                  playsInline
                  preload="metadata"
                  className="mt-3 max-h-[26dvh] w-full rounded-xl object-contain"
                />
              )}
              {slide.url && slide.media_type === "image" && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={slide.url} alt="" className="mt-3 max-h-[26dvh] w-full rounded-xl object-contain" />
              )}
              {slide.caption && <p className="mt-2 text-center text-sm break-words text-ivory/80">{slide.caption}</p>}
            </>
          ) : final ? (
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

        {slide && (
          <div className="mt-3 grid grid-cols-4 gap-2">
            {MONTHS.map((name, i) => {
              // Primera foto del mes; -1 si el mes no tiene fotos.
              const first = recap.findIndex((s) => s.month === i + 1);
              const active = slide.month === i + 1;
              return (
                <button
                  key={name}
                  aria-label={name}
                  aria-pressed={active}
                  disabled={first < 0}
                  onClick={() => {
                    vibrate();
                    go({ award: RECAP, step: first });
                  }}
                  className={`min-h-12 rounded-2xl text-sm font-semibold active:scale-95 disabled:opacity-25 ${
                    active ? "btn-gold" : "border border-gold/25 bg-smoke/70"
                  }`}
                >
                  {name.slice(0, 3)}
                </button>
              );
            })}
          </div>
        )}

        {!final && r && spoilers && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mt-3 rounded-3xl border border-wine/70 bg-wine/20 p-4"
          >
            <div className="mb-2 text-xs tracking-[0.25em] text-red-200/80 uppercase">
              Solo para vos · {r.isTie ? "Empate: elegí al ganador tocándolo en la tele" : r.chosen ? "Gana a dedo" : "Gana"}
              {r.round === 2 && (r.wonByFirstRound ? " · empate, definió la primera vuelta" : " · en segunda vuelta")}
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
          onClick={() => {
            vibrate();
            go({ award: MAP, step: 0 });
          }}
          className="mt-3 min-h-12 w-full rounded-full border border-gold/30 text-sm font-semibold text-ivory/80"
        >
          🗺️ Volver al mapa
        </button>
        </>
        )}
      </main>

      {!onMap && (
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
            {onRecap ? "⟲ Al principio" : "⟲ Reiniciar premio"}
          </button>
          <button
            disabled={final}
            onClick={() => {
              vibrate();
              go(nextPos(pos, total, recap.length, skip));
            }}
            className="btn-gold col-span-2 min-h-28 rounded-3xl text-3xl font-bold active:scale-[0.98]"
          >
            Siguiente →
          </button>
        </div>
      </footer>
      )}
    </div>
  );
}

function slideLabel(s?: RecapSlide): string {
  return s ? `${MONTHS[s.month - 1]}, ${s.media_type === "video" ? "video" : "foto"} ${s.index + 1} de ${s.count}` : "";
}
