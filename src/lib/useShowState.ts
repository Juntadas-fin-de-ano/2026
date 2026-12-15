"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AllData } from "./types";
import { fetchAllAdmin, subscribeSettings } from "./data";
import { adminCall } from "./adminApi";
import { buildRecap } from "./recap";
import { MAP, REVEAL_STEP, clampPos, type ShowPos } from "./showFlow";

/**
 * Estado compartido de la gala: datos + posición (premio/paso) sincronizada
 * con la fila de settings vía Supabase Realtime.
 */
export function useShowState(adminKey: string) {
  const [data, setData] = useState<AllData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pos, setPos] = useState<ShowPos>({ award: MAP, step: 0 });
  const lastLocal = useRef<{ pos: ShowPos; t: number } | null>(null);
  const awardsCount = data?.awards.length ?? 0;
  const photos = data?.recapPhotos;
  const recap = useMemo(() => buildRecap(photos ?? []), [photos]);
  const recapCount = recap.length;

  const apply = useCallback((d: AllData) => {
    setData(d);
    setPos(clampPos({ award: d.settings.show_award_index, step: d.settings.show_step }, d.awards.length, buildRecap(d.recapPhotos).length));
    setError(null);
  }, []);
  const fail = useCallback(
    (e: unknown) => setError(e instanceof Error ? e.message : "No se pudieron cargar los datos"),
    [],
  );

  const reload = useCallback(() => fetchAllAdmin(adminKey).then(apply, fail), [adminKey, apply, fail]);

  useEffect(() => {
    fetchAllAdmin(adminKey).then(apply, fail);
  }, [adminKey, apply, fail]);

  useEffect(() => {
    if (!awardsCount) return;
    return subscribeSettings((s) => {
      const incoming = { award: s.show_award_index, step: s.show_step };
      const mine = lastLocal.current;
      // Ignorar ecos viejos de nuestros propios cambios rápidos.
      if (mine && Date.now() - mine.t < 1500 && (mine.pos.award !== incoming.award || mine.pos.step !== incoming.step)) {
        return;
      }
      setPos(clampPos(incoming, awardsCount, recapCount));
      setData((d) => (d ? { ...d, settings: { ...d.settings, ...s } } : d));
    });
  }, [awardsCount, recapCount]);

  const done = data?.settings.show_done;
  const awards = data?.awards;

  /** Mueve la gala. Con resetDone, vacía la lista de premios entregados (reiniciar gala). */
  const go = useCallback(
    (p: ShowPos, opts: { resetDone?: boolean } = {}) => {
      const next = clampPos(p, awardsCount, recapCount);
      lastLocal.current = { pos: next, t: Date.now() };
      setPos(next);

      // Un premio cuenta como entregado cuando se llega a la revelación del ganador.
      let newDone: string[] | undefined = opts.resetDone ? [] : undefined;
      const id = awards?.[next.award]?.id;
      const base = newDone ?? done ?? [];
      if (id && next.step >= REVEAL_STEP && !base.includes(id)) newDone = [...base, id];
      if (newDone) {
        const nd = newDone;
        setData((d) => (d ? { ...d, settings: { ...d.settings, show_done: nd } } : d));
      }

      adminCall(adminKey, { action: "setShow", award: next.award, step: next.step, done: newDone }).catch((e) =>
        console.error("No se pudo guardar la posición", e),
      );
    },
    [adminKey, awardsCount, recapCount, awards, done],
  );

  /** Define un empate a mano: gana el candidato elegido (null lo vuelve a dejar empatado). */
  const chooseWinner = useCallback(
    (awardId: string, candidateId: string | null) => {
      setData((d) => {
        if (!d) return d;
        const tiebreaks = { ...d.settings.tiebreaks };
        if (candidateId) tiebreaks[awardId] = candidateId;
        else delete tiebreaks[awardId];
        return { ...d, settings: { ...d.settings, tiebreaks } };
      });
      adminCall(adminKey, { action: "setTiebreak", award_id: awardId, candidate_id: candidateId }).catch((e) => {
        alert(e instanceof Error ? e.message : "No se pudo guardar el ganador");
        void reload();
      });
    },
    [adminKey, reload],
  );

  return { data, error, recap, pos, go, reload, chooseWinner };
}
