"use client";

import { useCallback, useEffect, useState } from "react";
import type { Candidate } from "@/lib/types";
import type { AmigoStatus } from "@/lib/amigo";
import { adminCall } from "@/lib/adminApi";
import { Avatar } from "@/components/shared/Avatar";

/** Quién ya eligió en el amigo invisible. A propósito no muestra a quién: el admin también juega. */
export function AmigoTab({ candidates, adminKey }: { candidates: Candidate[]; adminKey: string }) {
  const [status, setStatus] = useState<AmigoStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      fetch("/api/amigo", { cache: "no-store" })
        .then((r) => r.json())
        .then(setStatus, () => setStatus(null)),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  async function remove(c: Candidate) {
    if (!confirm(`¿Borrar lo que eligió ${c.name}? Así puede volver a elegir. No vas a ver a quién le había regalado.`)) return;
    setBusy(true);
    try {
      await adminCall(adminKey, { action: "deleteGift", giver_id: c.id });
      await load();
    } catch (e) {
      alert(e instanceof Error ? e.message : "No se pudo borrar");
    } finally {
      setBusy(false);
    }
  }

  const done = new Set(status?.done ?? []);
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const allIn = candidates.length > 0 && candidates.every((c) => done.has(c.id));

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        Aparte de los premios. Cada uno entra a <b className="text-ivory">{origin}/amigo</b>, elige a quién le regala y
        deja una pista. Acá solo se ve quién ya eligió, nunca a quién.
      </p>
      <section className="gold-border rounded-3xl p-4">
        <h2 className="mb-3 flex items-baseline justify-between font-display text-2xl italic text-gold">
          🎁 Amigo invisible
          <span className="font-sans text-sm text-muted not-italic">
            {done.size} de {candidates.length} eligieron
          </span>
        </h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {candidates.map((c) => (
            <li key={c.id} className="flex items-center gap-3 rounded-2xl bg-ink/60 p-2">
              <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full">
                <Avatar candidate={c} textClass="text-sm" />
              </span>
              <span className="flex-1 font-semibold">{c.name}</span>
              {done.has(c.id) ? (
                <>
                  <span className="text-sm text-gold">Eligió ✓</span>
                  <button
                    disabled={busy}
                    onClick={() => void remove(c)}
                    aria-label={`Borrar lo de ${c.name}`}
                    className="min-h-11 px-3 text-red-300 disabled:opacity-30"
                  >
                    ✕
                  </button>
                </>
              ) : (
                <span className="pr-3 text-sm text-muted">Falta</span>
              )}
            </li>
          ))}
        </ul>
        {status && allIn && (status.withoutGift > 0 || status.withSeveral > 0) && (
          <p className="mt-3 rounded-2xl bg-wine/30 p-3 text-sm text-red-100">
            Ojo: {status.withoutGift} {status.withoutGift === 1 ? "se queda" : "se quedan"} sin regalo y{" "}
            {status.withSeveral} {status.withSeveral === 1 ? "recibe" : "reciben"} más de uno. No dice quiénes, para no
            spoilear.
          </p>
        )}
        {status && allIn && status.withoutGift === 0 && <p className="mt-3 text-sm text-gold">Todos tienen regalo. 🎉</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <a
            href={`/amigo/gala?key=${encodeURIComponent(adminKey)}`}
            target="_blank"
            rel="noreferrer"
            className="btn-gold inline-flex min-h-11 items-center rounded-full px-5 font-semibold"
          >
            Abrir la gala del amigo invisible ↗
          </a>
          <button onClick={() => void load()} className="min-h-11 rounded-full border border-gold/30 px-4 text-sm">
            ↻ Actualizar
          </button>
        </div>
      </section>
    </div>
  );
}
