"use client";

import type { Candidate, Nomination } from "@/lib/types";
import { Avatar } from "@/components/shared/Avatar";

/** Para elegir un video o sticker entre los nominados. Acá sí se puede votar lo propio. */
export function NomineePicker({
  nominations,
  candidates,
  selectedId,
  onPick,
}: {
  nominations: Nomination[];
  candidates: Candidate[];
  selectedId: string | undefined;
  onPick: (n: Nomination) => void;
}) {
  const byId = new Map(candidates.map((c) => [c.id, c]));
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {nominations.map((n) => {
        const c = byId.get(n.candidate_id);
        const selected = n.id === selectedId;
        const video = n.media_type === "video";
        return (
          <div
            key={n.id}
            className={`overflow-hidden rounded-3xl bg-ink/60 transition-shadow ${video ? "col-span-2 sm:col-span-3" : ""} ${
              selected
                ? "shadow-[0_0_0_3px_var(--color-gold),0_12px_40px_-8px_rgba(233,196,106,0.55)]"
                : "shadow-[0_0_0_1px_rgba(233,196,106,0.2)]"
            }`}
          >
            {video ? (
              // #t=0.1: para que el iPhone muestre el primer cuadro en vez de un rectángulo negro.
              <video
                src={`${n.media_url}#t=0.1`}
                controls
                playsInline
                preload="metadata"
                className="max-h-96 min-h-40 w-full bg-black"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={n.media_url}
                alt={`Sticker de ${c?.name ?? "?"}`}
                onClick={() => onPick(n)}
                className="aspect-square w-full cursor-pointer object-contain p-3"
              />
            )}
            <button
              type="button"
              onClick={() => onPick(n)}
              aria-pressed={selected}
              className={`flex min-h-14 w-full items-center gap-2 px-3 py-2 text-left ${selected ? "bg-gold/15" : ""}`}
            >
              <span className="h-8 w-8 shrink-0 overflow-hidden rounded-full">
                {c && <Avatar candidate={c} textClass="text-xs" />}
              </span>
              <span className={`min-w-0 flex-1 truncate font-semibold ${selected ? "text-gold" : ""}`}>
                {c?.name ?? "?"}
              </span>
              <span
                className={`flex h-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                  selected ? "btn-gold w-8" : video ? "border border-gold/40 px-4 text-gold" : "w-8 border border-gold/30"
                }`}
              >
                {selected ? "✓" : video ? "Votar" : ""}
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
