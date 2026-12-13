"use client";

import { useEffect, useRef, useState } from "react";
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

/** Dónde cae lo que se arrastra: antes de beforeId, o al final del mes si es null. */
interface Drop {
  month: number;
  beforeId: string | null;
}

/** Las fotos y videos del rewind del año, mes por mes. */
export function RecapTab({ photos: savedPhotos, ...rest }: Props) {
  // El orden nuevo se ve al toque, mientras se guarda.
  const [pending, setPending] = useState<{ month: number; ids: string[] } | null>(null);
  const photos = pending
    ? savedPhotos.map((p) => {
        const i = pending.ids.indexOf(p.id);
        return i < 0 ? p : { ...p, month: pending.month, sort_order: i };
      })
    : savedPhotos;

  async function place(id: string, { month, beforeId }: Drop) {
    const before = photosOf(photos, month).map((p) => p.id);
    const ids = before.filter((x) => x !== id);
    ids.splice(beforeId ? ids.indexOf(beforeId) : ids.length, 0, id);
    if (ids.join() === before.join()) return;
    setPending({ month, ids });
    try {
      await rest.act({ action: "orderRecapPhotos", ids, month });
    } finally {
      setPending(null);
    }
  }

  const { drag, start } = useDrag(photos, place);
  const dragged = drag && photos.find((p) => p.id === drag.id);

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        Se ven en la gala al tocar la fuente del medio de la isla. Con 3 o 4 por mes queda bien. Los meses vacíos se
        saltean. También van videos (hasta 50 MB). La descripción es opcional: se ve debajo, se lee en voz alta y se
        guarda sola al salir del cuadro. Para cambiar el orden, arrastrá desde ⠿; también podés pasarlas a otro mes.
      </p>
      {MONTHS.map((name, i) => (
        <MonthRow key={name} name={name} month={i + 1} photos={photosOf(photos, i + 1)} drag={drag} onGrab={start} {...rest} />
      ))}
      {drag && dragged && (
        <div
          className="pointer-events-none fixed z-50 w-32 -translate-x-1/2 -translate-y-1/2 rotate-3 overflow-hidden rounded-2xl border-2 border-gold bg-ink shadow-2xl"
          style={{ left: drag.x, top: drag.y }}
        >
          {dragged.media_type === "video" ? (
            <video src={`${dragged.url}#t=0.1`} muted playsInline preload="metadata" className="aspect-[4/3] w-full object-contain" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={dragged.url} alt="" className="aspect-[4/3] w-full object-contain" />
          )}
        </div>
      )}
    </div>
  );
}

interface Drag {
  id: string;
  x: number;
  y: number;
  drop: Drop | null;
}

/** Arrastre con mouse o dedo. Cerca del borde de la pantalla, la página se desplaza sola. */
function useDrag(photos: RecapPhoto[], onDrop: (id: string, drop: Drop) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const latest = useRef({ photos, onDrop });
  useEffect(() => {
    latest.current = { photos, onDrop };
  });
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), []);

  function dropAt(x: number, y: number): Drop | null {
    const el = document.elementFromPoint(x, y);
    const month = Number(el?.closest<HTMLElement>("[data-month]")?.dataset.month);
    if (!month) return null;
    const card = el?.closest<HTMLElement>("[data-photo]");
    if (!card) return { month, beforeId: null };
    const box = card.getBoundingClientRect();
    const id = card.dataset.photo!;
    if (x < box.left + box.width / 2) return { month, beforeId: id };
    const list = photosOf(latest.current.photos, month);
    return { month, beforeId: list[list.findIndex((p) => p.id === id) + 1]?.id ?? null };
  }

  function start(e: React.PointerEvent, id: string) {
    if (e.button !== 0 || !e.isPrimary || cancel.current) return;
    const { pointerId, clientX, clientY } = e;
    let x = clientX;
    let y = clientY;
    let moving = false;
    let frame = 0;

    const tick = () => {
      const edge = 90;
      // Arriba hay un encabezado fijo: la zona empieza un poco más abajo.
      const top = (document.querySelector("header")?.getBoundingClientRect().bottom ?? 0) + 40;
      const dy = y < top ? Math.max(y - top, -edge) : y > innerHeight - edge ? y - innerHeight + edge : 0;
      if (dy) window.scrollBy({ top: dy / 6, behavior: "instant" });
      setDrag({ id, x, y, drop: dropAt(x, y) });
      frame = requestAnimationFrame(tick);
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      x = ev.clientX;
      y = ev.clientY;
      if (moving || Math.hypot(x - clientX, y - clientY) < 6) return;
      moving = true;
      tick();
    };
    const end = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("keydown", key);
      cancel.current = null;
      setDrag(null);
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const drop = moving ? dropAt(ev.clientX, ev.clientY) : null;
      end();
      // Soltarla sobre su propio lugar no cambia nada.
      if (drop && drop.beforeId !== id) latest.current.onDrop(id, drop);
    };
    const key = (ev: KeyboardEvent) => ev.key === "Escape" && end();

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", end);
    window.addEventListener("keydown", key);
    cancel.current = end;
  }

  return { drag, start };
}

function MonthRow({
  name,
  month,
  photos,
  act,
  reload,
  adminKey,
  busy,
  drag,
  onGrab,
}: Props & { name: string; month: number; drag: Drag | null; onGrab: (e: React.PointerEvent, id: string) => void }) {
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

  const drop = drag?.drop?.month === month ? drag.drop : null;

  return (
    <section data-month={month} className={`gold-border rounded-3xl p-4 ${drop ? "bg-gold/5" : ""}`}>
      <h2 className="mb-3 flex items-baseline justify-between font-display text-2xl italic text-gold">
        {name}
        <span className="font-sans text-sm text-muted not-italic">
          {photos.length === 0 ? "vacío" : photos.length}
        </span>
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {photos.map((p, i) => (
          <li
            key={p.id}
            data-photo={p.id}
            className={`relative rounded-2xl border border-gold/15 bg-ink/60 ${drag?.id === p.id ? "opacity-35" : ""}`}
          >
            {drop?.beforeId === p.id && <DropMark side="-left-2" />}
            {drop && !drop.beforeId && i === photos.length - 1 && <DropMark side="-right-2" />}
            <button
              type="button"
              aria-hidden
              tabIndex={-1}
              title="Arrastrar para cambiar el orden"
              disabled={locked}
              onPointerDown={(e) => onGrab(e, p.id)}
              onContextMenu={(e) => e.preventDefault()}
              className="absolute top-1 left-1 z-10 flex size-11 cursor-grab touch-none items-center justify-center rounded-xl bg-ink/80 text-2xl text-gold select-none disabled:opacity-25"
            >
              ⠿
            </button>
            {p.media_type === "video" ? (
              <VideoPreview src={p.url} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.url} alt={`${name}, foto ${i + 1}`} loading="lazy"
                draggable={false}
                onPointerDown={(e) => {
                  // Con el dedo, la foto sirve para desplazar la página: ahí se arrastra desde el botón.
                  if (e.pointerType === "mouse" && !locked) onGrab(e, p.id);
                }}
                className="aspect-[4/3] w-full cursor-grab rounded-t-2xl object-contain select-none"
              />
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

/** La raya dorada que marca dónde va a quedar. */
function DropMark({ side }: { side: string }) {
  return <span className={`pointer-events-none absolute inset-y-0 ${side} z-20 w-1 rounded-full bg-gold`} />;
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
        className="aspect-[4/3] w-full rounded-t-2xl bg-black object-contain"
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
  // Si lo guardado cambió por otro lado y acá no se tocó nada, se muestra lo nuevo.
  const [shown, setShown] = useState(saved);
  if (shown !== saved) {
    setShown(saved);
    if (text === shown) setText(saved);
  }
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
