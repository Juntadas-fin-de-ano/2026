"use client";

import { MAX_IMAGE_BYTES, validateUpload } from "./limits";

const MAX_DIM = 1920;
const QUALITY = 0.8;

function canvasToBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
}

async function decode(file: File): Promise<{ src: CanvasImageSource; w: number; h: number; close?: () => void }> {
  if ("createImageBitmap" in window) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { src: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() };
    } catch {}
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { src: img, w: img.naturalWidth, h: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Achica la imagen a 1920px y la pasa a WebP (o JPEG si el navegador no sabe WebP). */
export async function compressImage(file: File): Promise<Blob> {
  if (file.type === "image/gif") return file; // no romper los GIFs animados
  let decoded;
  try {
    decoded = await decode(file);
  } catch {
    return file; // formato que el navegador no sabe abrir (ej. HEIC en Chrome): va tal cual
  }
  const scale = Math.min(1, MAX_DIM / Math.max(decoded.w, decoded.h));
  const w = Math.round(decoded.w * scale);
  const h = Math.round(decoded.h * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(decoded.src, 0, 0, w, h);
  decoded.close?.();

  let blob = await canvasToBlob(canvas, "image/webp");
  if (!blob || blob.type !== "image/webp") blob = await canvasToBlob(canvas, "image/jpeg");
  if (!blob) return file;
  return blob.size < file.size || file.size > MAX_IMAGE_BYTES ? blob : file;
}

/** Tipo del archivo, adivinado por la extensión si el navegador no lo dice. */
export function guessType(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "mov") return "video/quicktime";
  if (ext === "mp4" || ext === "m4v") return "video/mp4";
  if (ext === "webm") return "video/webm";
  return "";
}

/**
 * Tipo real del archivo, mirando el contenido: los stickers de WhatsApp son WebP, pero según
 * cómo se guarden llegan sin extensión, como .bin o con otra equivocada.
 */
export async function detectType(file: File): Promise<string> {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const text = String.fromCharCode(...head);
  if (text.startsWith("RIFF") && text.slice(8) === "WEBP") return "image/webp";
  if (text.startsWith("\x89PNG")) return "image/png";
  if (text.startsWith("GIF8")) return "image/gif";
  if (text.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (/\.was$/i.test(file.name)) {
    throw new Error("es un sticker oficial de WhatsApp (.was) y los navegadores no lo abren; grabá la pantalla y subilo como video");
  }
  return guessType(file);
}

interface UploadOpts {
  purpose: "vote" | "candidate" | "recap" | "nominee";
  awardId?: string;
  adminKey?: string;
  onProgress?: (fraction: number) => void;
}

/** Pide URL prefirmada y sube directo a R2. Devuelve la URL pública. */
export async function uploadToR2(blob: Blob, opts: UploadOpts): Promise<string> {
  const contentType = blob.type || "application/octet-stream";
  const problem = validateUpload(contentType, blob.size);
  if (problem) throw new Error(problem);

  const res = await fetch("/api/upload-url", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(opts.adminKey ? { "x-admin-key": opts.adminKey } : {}),
    },
    body: JSON.stringify({
      contentType,
      size: blob.size,
      awardId: opts.awardId,
      purpose: opts.purpose,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "No se pudo preparar la subida.");
  const { uploadUrl, publicUrl } = json as { uploadUrl: string; publicUrl: string };

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) opts.onProgress?.(e.loaded / e.total);
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`La subida falló (${xhr.status}).`));
    xhr.onerror = () => reject(new Error("Se cortó la subida. ¿Tenés señal?"));
    xhr.send(blob);
  });
  opts.onProgress?.(1);
  return publicUrl;
}
