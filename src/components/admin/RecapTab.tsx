"use client";

import { useState } from "react";
import type { RecapPhoto } from "@/lib/types";
import { CAPTION_MAX, MONTHS, photosOf } from "@/lib/recap";
import { adminCall } from "@/lib/adminApi";
import { compressImage, detectType, uploadToR2 } from "@/lib/upload";

interface Props {
  photos: RecapPhoto[];
  act: (body: Record<string, unknown>) => Promise<void>;
  reload: () => Promise<void>;
  adminKey: string;
  busy: boolean;
}

/** Las fotos y videos del rewind del año, mes por mes. */
export function RecapTab({ photos, ...rest }: Props) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        Se ven en la gala al tocar la fuente del medio de la isla. Con 3 o 4 por mes queda bien. Los meses vacíos se
        saltean. También van videos (hasta 50 MB). La descripción es opcional: se ve debajo, se lee en voz alta y se
        guarda sola al salir del cuadro.
      </p>
      {MONTHS.map((name, i) => (
        <MonthRow key={name} name={name} month={i + 1} photos={photosOf(photos, i + 1)} {...rest} />
      ))}
    </div>
  );
}

function MonthRow({ name, month, photos, act, reload, adminKey, busy }: Props & { name: string; month: number }) {
  const [status, setStatus] = useState<string | null>(null);
  const locked = busy || status != null;

  async function onFiles(files: File[]) {
    if (files.length === 0) return;
    let order = Math.max(-1, ...photos.map((p) => p.sort_order)) + 1;
    const failed: string[] = [];
    for (const [i, file] of files.entries()) {
      setStatus(`Subiendo ${i + 1} de ${files.length}…`);
      try {
        const type = await detectType(file);
        const video = type.startsWith("video/");
        const typed = file.type === type ? file : new File([file], file.name, { type });
        const blob = video ? typed : await compressImage(typed);
        if (/hei[cf]/i.test(blob.type)) throw new Error("es HEIC y este navegador no lo abre; pasala a JPG");
        const url = await uploadToR2(blob, {
          purpose: "recap",
          adminKey,
          onProgress: (p) => setStatus(`Subiendo ${i + 1} de ${files.length}… ${Math.round(p * 100)}%`),
        });
        await adminCall(adminKey, {
          action: "addRecapPhoto",
          month,
          media_type: video ? "video" : "image",
          url,
          sort_order: order++,
        });
      } catch (e) {
        failed.push(`${file.name}: ${e instanceof Error ? e.message : "no se pudo subir"}`);
      }
    }
    await reload();
    setStatus(null);
    if (failed.length > 0) alert(`No se subieron:\n\n${failed.join("\n")}`);
  }

  function move(from: number, to: number) {
    const ids = photos.map((p) => p.id);
    ids.splice(to, 0, ...ids.splice(from, 1));
    return act({ action: "orderRecapPhotos", ids });
  }

  return (
    <section className="gold-border rounded-3xl p-4">
      <h2 className="mb-3 flex items-baseline justify-between font-display text-2xl italic text-gold">
        {name}
        <span className="font-sans text-sm text-muted not-italic">
          {photos.length === 0 ? "vacío" : photos.length}
        </span>
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {photos.map((p, i) => (
          <li key={p.id} className="overflow-hidden rounded-2xl border border-gold/15 bg-ink/60">
            {p.media_type === "video" ? (
              <VideoPreview src={p.url} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.url} alt={`${name}, foto ${i + 1}`} loading="lazy" className="aspect-[4/3] w-full object-contain" />
            )}
            <CaptionField photo={p} label={`Descripción de ${name}, número ${i + 1}`} reload={reload} adminKey={adminKey} />
            <div className="flex">
              <button
                aria-label="Mover antes"
                disabled={locked || i === 0}
                onClick={() => move(i, i - 1)}
                className="min-h-11 flex-1 disabled:opacity-25"
              >
                ←
              </button>
              <button
                aria-label="Borrar"
                disabled={locked}
                onClick={() => confirm(`¿Sacar ${p.media_type === "video" ? "este video" : "esta foto"} de ${name}?`) && act({ action: "deleteRecapPhoto", id: p.id })}
                className="min-h-11 flex-1 text-red-300 disabled:opacity-25"
              >
                ✕
              </button>
              <button
                aria-label="Mover después"
                disabled={locked || i === photos.length - 1}
                onClick={() => move(i, i + 1)}
                className="min-h-11 flex-1 disabled:opacity-25"
              >
                →
              </button>
            </div>
          </li>
        ))}
        <li>
          <label
            className={`flex h-full min-h-24 w-full cursor-pointer items-center justify-center rounded-2xl border border-dashed border-gold/40 p-2 text-center text-sm font-semibold text-gold ${locked ? "pointer-events-none opacity-60" : ""}`}
          >
            {status ?? "+ Fotos o videos"}
            <input
              type="file"
              accept="image/*,video/*"
              multiple
              disabled={locked}
              className="sr-only"
              onChange={(e) => {
                const files = [...(e.target.files ?? [])];
                e.target.value = "";
                void onFiles(files);
              }}
            />
          </label>
        </li>
      </ul>
    </section>
  );
}

/** Avisa si este navegador no puede mostrar el video (pasa con algunos .mov de iPhone). */
function VideoPreview({ src }: { src: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <>
      <video
        src={`${src}#t=0.1`}
        controls
        playsInline
        preload="metadata"
        className="aspect-[4/3] w-full bg-black object-contain"
        onError={() => setBroken(true)}
        onLoadedMetadata={(e) => setBroken(e.currentTarget.videoWidth === 0)}
      />
      {broken && (
        <p className="px-2 pt-2 text-xs text-red-300">Este navegador no puede mostrarlo. Pasalo a MP4 (H.264) y subilo de nuevo.</p>
      )}
    </>
  );
}

/** Se guarda al salir del cuadro, sin bloquear los demás botones mientras tanto. */
function CaptionField({
  photo,
  label,
  reload,
  adminKey,
}: Pick<Props, "reload" | "adminKey"> & { photo: RecapPhoto; label: string }) {
  const saved = photo.caption ?? "";
  const [text, setText] = useState(saved);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const dirty = text.trim() !== saved;

  async function save() {
    const caption = text.replace(/\s+/g, " ").trim();
    setText(caption);
    if (caption === saved) return;
    setState("saving");
    try {
      await adminCall(adminKey, { action: "setRecapCaption", id: photo.id, caption });
      await reload();
      setState("saved");
    } catch (e) {
      setState("error");
      alert(e instanceof Error ? e.message : "No se pudo guardar la descripción");
    }
  }

  return (
    <div className="px-2 pt-2">
      <textarea
        aria-label={label}
        value={text}
        maxLength={CAPTION_MAX}
        rows={3}
        placeholder="Descripción (opcional)"
        onChange={(e) => {
          setText(e.target.value.replace(/\n/g, " "));
          if (state !== "saving") setState("idle");
        }}
        onBlur={() => void save()}
        className="w-full resize-none rounded-xl border border-gold/20 bg-ink px-3 py-2 text-base outline-none focus:border-gold"
      />
      <div className="flex min-h-4 justify-between text-xs text-muted" aria-live="polite">
        <span className={state === "error" ? "text-red-300" : ""}>
          {state === "saving" ? "Guardando…" : state === "error" || dirty ? "Sin guardar" : state === "saved" ? "Guardado ✓" : ""}
        </span>
        <span>{text.length > CAPTION_MAX - 40 && `${text.length}/${CAPTION_MAX}`}</span>
      </div>
    </div>
  );
}
