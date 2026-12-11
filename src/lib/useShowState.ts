"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AllData } from "./types";
import { fetchAllAdmin, subscribeSettings } from "./data";
import { adminCall } from "./adminApi";
import { clampPos, type ShowPos } from "./showFlow";

/**
 * Estado compartido de la gala: datos + posición (premio/paso) sincronizada
 * con la fila de settings vía Supabase Realtime.
 */
export function useShowState(adminKey: string) {
  const [data, setData] = useState<AllData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pos, setPos] = useState<ShowPos>({ award: 0, step: 0 });
  const lastLocal = useRef<{ pos: ShowPos; t: number } | null>(null);
  const awardsCount = data?.awards.length ?? 0;

  const apply = useCallback((d: AllData) => {
    setData(d);
    setPos(clampPos({ award: d.settings.show_award_index, step: d.settings.show_step }, d.awards.length));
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
      setPos(clampPos(incoming, awardsCount));
      setData((d) => (d ? { ...d, settings: { ...d.settings, ...s } } : d));
    });
  }, [awardsCount]);

  const go = useCallback(
    (p: ShowPos) => {
      const next = clampPos(p, awardsCount);
      lastLocal.current = { pos: next, t: Date.now() };
      setPos(next);
      adminCall(adminKey, { action: "setShow", award: next.award, step: next.step }).catch((e) =>
        console.error("No se pudo guardar la posición", e),
      );
    },
    [adminKey, awardsCount],
  );

  return { data, error, pos, go, reload };
}
