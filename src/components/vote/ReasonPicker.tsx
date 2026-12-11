"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { ContentType, ReasonMode } from "@/lib/types";
import { uploadToR2 } from "@/lib/upload";
import { MAX_VIDEO_BYTES, VIDEO_TYPES } from "@/lib/limits";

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
  { id: "video", label: "Video", icon: "🎬" },
];

/** Tipos de respuesta que acepta cada modo de premio. */
export function allowedTypes(mode: ReasonMode): ContentType[] {
  return mode === "text" ? ["text"] : mode === "video" ? ["video"] : mode === "text_video" ? ["text", "video"] : [];
}

/** Ajusta el tipo elegido a lo que permite el premio. */
export function normalizeReason(r: Reason, mode: ReasonMode): Reason {
  const allowed = allowedTypes(mode);
  if (allowed.length === 0) return { ...r, type: "none" };
  return allowed.includes(r.type) ? r : { ...r, type: allowed[0] };
}

/** ¿Ya completó lo que pide el premio? */
export function reasonComplete(r: Reason, mode: ReasonMode): boolean {
  return mode === "none" || reasonToRow(r, mode).content_type !== "none";
}

const TEXT_MAX = 280;

function guessType(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "mov") return "video/quicktime";
  if (ext === "mp4" || ext === "m4v") return "video/mp4";
  if (ext === "webm") return "video/webm";
  return "";
}

interface Props {
  awardId: string;
  mode: ReasonMode;
  value: Reason;
  onChange: (r: Reason) => void;
  onUploadingChange: (uploading: boolean) => void;
}

export function ReasonPicker({ awardId, mode, value: raw, onChange, onUploadingChange }: Props) {
  const value = normalizeReason(raw, mode);
  const tabs = TABS.filter((t) => allowedTypes(mode).includes(t.id));
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tooBigVideo, setTooBigVideo] = useState(false);

  const setType = (type: ContentType) => {
    setError(null);
    setTooBigVideo(false);
    onChange({ ...value, type });
  };

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setTooBigVideo(false);
    const type = guessType(file);

    if (!(VIDEO_TYPES as readonly string[]).includes(type)) {
      setError("Ese formato de video no va. Usá MP4, MOV o WebM.");
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setTooBigVideo(true);
      return;
    }

    onUploadingChange(true);
    setProgress(0);
    try {
      const blob: Blob = file.type ? file : new Blob([file], { type });
      const url = await uploadToR2(blob, {
        purpose: "vote",
        awardId,
        onProgress: setProgress,
      });
      onChange({ ...value, type: "video", videoUrl: url });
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
        <h3 className="font-display text-2xl italic text-gold">
          {mode === "text" ? "¿Qué frase?" : mode === "video" ? "¿Qué video?" : "¿Por qué?"}
        </h3>
        <span className="text-xs uppercase tracking-[0.2em] text-muted">obligatorio</span>
      </div>

      <div className={`no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 ${tabs.length < 2 ? "hidden" : ""}`}>
        {tabs.map((t) => {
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

          {value.type === "video" && (
            <MediaPane
              url={value.videoUrl}
              progress={progress}
              onFile={handleFile}
              onClear={() => onChange({ ...value, videoUrl: null })}
            />
          )}

        </motion.div>
      </AnimatePresence>

      {tooBigVideo && (
        <div className="mt-3 rounded-2xl border border-wine bg-wine/30 p-3 text-sm">
          <p>Ese video pesa más de 50 MB. 🐘 Recortalo o mandalo en menor calidad y probá de nuevo.</p>
        </div>
      )}
      {error && <p className="mt-3 rounded-2xl bg-wine/40 p-3 text-sm">{error}</p>}
    </div>
  );
}

function MediaPane({
  url,
  progress,
  onFile,
  onClear,
}: {
  url: string | null;
  progress: number | null;
  onFile: (f: File | undefined) => void;
  onClear: () => void;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const accept = VIDEO_TYPES.join(",") + ",video/*";

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    onFile(e.target.files?.[0]);
    e.target.value = "";
  };

  if (progress !== null) {
    return (
      <div className="py-3">
        <div className="mb-2 flex justify-between text-sm">
          <span className="text-muted">Subiendo el video…</span>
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
          <video src={url} controls playsInline className="max-h-72 w-full" />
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
      <input ref={cameraRef} type="file" accept="video/*" capture="environment" className="hidden" onChange={pick} />
      <input ref={galleryRef} type="file" accept={accept} className="hidden" onChange={pick} />
      <button
        type="button"
        onClick={() => cameraRef.current?.click()}
        className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border border-gold/30 bg-ink/60 p-3 text-sm font-semibold active:scale-95"
      >
        <span className="text-3xl">🎥</span>
        Grabar video
      </button>
      <button
        type="button"
        onClick={() => galleryRef.current?.click()}
        className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border border-gold/30 bg-ink/60 p-3 text-sm font-semibold active:scale-95"
      >
        <span className="text-3xl">🖼️</span>
        Elegir de la galería
      </button>
      <p className="col-span-2 text-center text-xs text-muted">Hasta 50 MB.</p>
    </div>
  );
}

/** Convierte lo que eligió en las columnas de la tabla votes. */
export function reasonToRow(
  raw: Reason,
  mode: ReasonMode,
): {
  content_type: ContentType;
  text: string | null;
  media_url: string | null;
} {
  const r = normalizeReason(raw, mode);
  if (r.type === "text" && r.text.trim()) return { content_type: "text", text: r.text.trim(), media_url: null };
  if (r.type === "video" && r.videoUrl) return { content_type: "video", text: null, media_url: r.videoUrl };
  return { content_type: "none", text: null, media_url: null };
}

export function reasonIcon(r: Reason, mode: ReasonMode): string {
  const row = reasonToRow(r, mode);
  return { text: "💬", image: "📸", video: "🎬", link: "🔗", none: "🤷" }[row.content_type];
}
