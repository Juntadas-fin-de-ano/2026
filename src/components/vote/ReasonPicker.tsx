"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { ContentType } from "@/lib/types";
import { compressImage, uploadToR2 } from "@/lib/upload";
import { MAX_VIDEO_BYTES, VIDEO_TYPES } from "@/lib/limits";
import { isValidUrl, linkKind } from "@/lib/media";

export interface Reason {
  type: ContentType;
  text: string;
  link: string;
  imageUrl: string | null;
  videoUrl: string | null;
}

export const EMPTY_REASON: Reason = {
  type: "none",
  text: "",
  link: "",
  imageUrl: null,
  videoUrl: null,
};

const TABS: { id: ContentType; label: string; icon: string }[] = [
  { id: "text", label: "Frase", icon: "💬" },
  { id: "image", label: "Imagen", icon: "📸" },
  { id: "video", label: "Video", icon: "🎬" },
  { id: "link", label: "Link", icon: "🔗" },
  { id: "none", label: "Solo porque sí", icon: "🤷" },
];

const TEXT_MAX = 280;

function guessType(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "mov") return "video/quicktime";
  if (ext === "mp4" || ext === "m4v") return "video/mp4";
  if (ext === "webm") return "video/webm";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "heic") return "image/heic";
  return "";
}

interface Props {
  awardId: string;
  value: Reason;
  onChange: (r: Reason) => void;
  onUploadingChange: (uploading: boolean) => void;
}

export function ReasonPicker({ awardId, value, onChange, onUploadingChange }: Props) {
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tooBigVideo, setTooBigVideo] = useState(false);

  const setType = (type: ContentType) => {
    setError(null);
    setTooBigVideo(false);
    onChange({ ...value, type });
  };

  async function handleFile(file: File | undefined, kind: "image" | "video") {
    if (!file) return;
    setError(null);
    setTooBigVideo(false);
    const type = guessType(file);

    if (kind === "video") {
      if (!(VIDEO_TYPES as readonly string[]).includes(type)) {
        setError("Ese formato de video no va. Usá MP4, MOV o WebM.");
        return;
      }
      if (file.size > MAX_VIDEO_BYTES) {
        setTooBigVideo(true);
        return;
      }
    } else if (!type.startsWith("image/")) {
      setError("Eso no parece una imagen.");
      return;
    }

    onUploadingChange(true);
    setProgress(0);
    try {
      let blob: Blob = file.type ? file : new Blob([file], { type });
      if (kind === "image") blob = await compressImage(file);
      const url = await uploadToR2(blob, {
        purpose: "vote",
        awardId,
        onProgress: setProgress,
      });
      onChange(
        kind === "image"
          ? { ...value, type: "image", imageUrl: url }
          : { ...value, type: "video", videoUrl: url },
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir. Probá de nuevo.");
    } finally {
      setProgress(null);
      onUploadingChange(false);
    }
  }

  const uploading = progress !== null;

  return (
    <div className="gold-border rounded-3xl p-4">
      <div className="mb-3 flex items-baseline justify-between">
        <h3 className="font-display text-2xl italic text-gold">¿Por qué?</h3>
        <span className="text-xs uppercase tracking-[0.2em] text-muted">opcional</span>
      </div>

      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
        {TABS.map((t) => {
          const active = value.type === t.id;
          return (
            <button
              key={t.id}
              type="button"
              disabled={uploading}
              onClick={() => setType(t.id)}
              className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition ${
                active ? "btn-gold" : "border border-gold/25 bg-smoke/60 text-ivory/80"
              }`}
            >
              <span aria-hidden>{t.icon}</span>
              {t.label}
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={value.type}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.18 }}
        >
          {value.type === "text" && (
            <div>
              <textarea
                value={value.text}
                maxLength={TEXT_MAX}
                rows={3}
                onChange={(e) => onChange({ ...value, text: e.target.value })}
                placeholder="Contá la anécdota. Sin piedad."
                className="w-full resize-none rounded-2xl border border-gold/25 bg-ink/70 p-4 text-base text-ivory placeholder:text-muted/70 focus:border-gold focus:outline-none"
              />
              <div className="mt-1 text-right text-xs text-muted">
                {value.text.length}/{TEXT_MAX}
              </div>
            </div>
          )}

          {(value.type === "image" || value.type === "video") && (
            <MediaPane
              kind={value.type}
              url={value.type === "image" ? value.imageUrl : value.videoUrl}
              progress={progress}
              onFile={(f) => handleFile(f, value.type as "image" | "video")}
              onClear={() =>
                onChange(
                  value.type === "image"
                    ? { ...value, imageUrl: null }
                    : { ...value, videoUrl: null },
                )
              }
            />
          )}

          {value.type === "link" && <LinkPane value={value.link} onChange={(link) => onChange({ ...value, link })} />}

          {value.type === "none" && (
            <p className="py-2 text-center text-muted">
              Porque sí. No hace falta explicar lo obvio. 🤷
            </p>
          )}
        </motion.div>
      </AnimatePresence>

      {tooBigVideo && (
        <div className="mt-3 rounded-2xl border border-wine bg-wine/30 p-3 text-sm">
          <p>
            Ese video pesa más de 50 MB. 🐘 Subilo a <b>YouTube</b>, <b>Instagram</b> o <b>Drive</b> y
            pegá el link.
          </p>
          <button
            type="button"
            onClick={() => setType("link")}
            className="mt-2 min-h-11 rounded-full border border-gold/40 px-4 font-semibold text-gold"
          >
            Pegar un link
          </button>
        </div>
      )}
      {error && <p className="mt-3 rounded-2xl bg-wine/40 p-3 text-sm">{error}</p>}
    </div>
  );
}

function MediaPane({
  kind,
  url,
  progress,
  onFile,
  onClear,
}: {
  kind: "image" | "video";
  url: string | null;
  progress: number | null;
  onFile: (f: File | undefined) => void;
  onClear: () => void;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const accept = kind === "image" ? "image/*" : VIDEO_TYPES.join(",") + ",video/*";

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    onFile(e.target.files?.[0]);
    e.target.value = "";
  };

  if (progress !== null) {
    return (
      <div className="py-3">
        <div className="mb-2 flex justify-between text-sm">
          <span className="text-muted">Subiendo{kind === "video" ? " el video" : " la foto"}…</span>
          <span className="font-semibold text-gold">{Math.round(progress * 100)}%</span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-smoke">
          <motion.div
            className="h-full rounded-full btn-gold"
            animate={{ width: `${Math.max(4, progress * 100)}%` }}
            transition={{ ease: "easeOut" }}
          />
        </div>
      </div>
    );
  }

  if (url) {
    return (
      <div>
        <div className="overflow-hidden rounded-2xl border border-gold/30 bg-ink">
          {kind === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="Tu imagen" className="max-h-72 w-full object-contain" />
          ) : (
            <video src={url} controls playsInline className="max-h-72 w-full" />
          )}
        </div>
        <button
          type="button"
          onClick={onClear}
          className="mt-3 min-h-11 w-full rounded-full border border-gold/30 text-sm font-semibold text-ivory/80"
        >
          Quitar y elegir otro
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3">
      <input
        ref={cameraRef}
        type="file"
        accept={kind === "image" ? "image/*" : "video/*"}
        capture="environment"
        className="hidden"
        onChange={pick}
      />
      <input ref={galleryRef} type="file" accept={accept} className="hidden" onChange={pick} />
      <button
        type="button"
        onClick={() => cameraRef.current?.click()}
        className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border border-gold/30 bg-ink/60 p-3 text-sm font-semibold active:scale-95"
      >
        <span className="text-3xl">{kind === "image" ? "📷" : "🎥"}</span>
        {kind === "image" ? "Sacar foto" : "Grabar video"}
      </button>
      <button
        type="button"
        onClick={() => galleryRef.current?.click()}
        className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border border-gold/30 bg-ink/60 p-3 text-sm font-semibold active:scale-95"
      >
        <span className="text-3xl">🖼️</span>
        Elegir de la galería
      </button>
      <p className="col-span-2 text-center text-xs text-muted">
        {kind === "image" ? "Hasta 10 MB. La achicamos nosotros." : "Hasta 50 MB. Si es más largo, mejor un link."}
      </p>
    </div>
  );
}

function LinkPane({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const valid = isValidUrl(value);
  const kind = valid ? linkKind(value.trim()) : null;
  const hint =
    kind === "youtube"
      ? "YouTube ✓ Se va a ver en la tele."
      : kind === "drive"
        ? "Drive ✓ Acordate de compartirlo como “cualquiera con el link”."
        : kind === "instagram"
          ? "Instagram ✓ Se va a mostrar el link en pantalla."
          : kind
            ? "Link ✓"
            : null;
  return (
    <div>
      <input
        type="url"
        inputMode="url"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="https://youtu.be/…"
        className="min-h-12 w-full rounded-2xl border border-gold/25 bg-ink/70 px-4 text-base text-ivory placeholder:text-muted/70 focus:border-gold focus:outline-none"
      />
      <p className={`mt-2 text-sm ${value && !valid ? "text-red-300" : "text-muted"}`}>
        {value && !valid ? "Eso no parece un link. Tiene que empezar con https://" : hint ?? "YouTube, Instagram, Drive o lo que sea."}
      </p>
    </div>
  );
}

/** Convierte lo que eligió en las columnas de la tabla votes. */
export function reasonToRow(r: Reason): {
  content_type: ContentType;
  text: string | null;
  media_url: string | null;
} {
  if (r.type === "text" && r.text.trim()) return { content_type: "text", text: r.text.trim(), media_url: null };
  if (r.type === "image" && r.imageUrl) return { content_type: "image", text: null, media_url: r.imageUrl };
  if (r.type === "video" && r.videoUrl) return { content_type: "video", text: null, media_url: r.videoUrl };
  if (r.type === "link" && isValidUrl(r.link)) return { content_type: "link", text: null, media_url: r.link.trim() };
  return { content_type: "none", text: null, media_url: null };
}

export function reasonIcon(r: Reason): string {
  const row = reasonToRow(r);
  return { text: "💬", image: "📸", video: "🎬", link: "🔗", none: "🤷" }[row.content_type];
}
