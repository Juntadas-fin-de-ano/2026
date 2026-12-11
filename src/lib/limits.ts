export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"] as const;

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heif",
  "image/avif": "avif",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
};

export function extFor(contentType: string): string {
  return EXT[contentType] ?? contentType.split("/")[1]?.replace(/[^a-z0-9]/gi, "") ?? "bin";
}

/** Devuelve un mensaje de error en criollo, o null si está todo bien. */
export function validateUpload(contentType: string, size: number): string | null {
  if (!contentType || !Number.isFinite(size) || size <= 0) return "Archivo inválido.";
  const isImage = contentType.startsWith("image/") && contentType !== "image/svg+xml";
  const isVideo = (VIDEO_TYPES as readonly string[]).includes(contentType);
  if (!isImage && !isVideo) return "Ese tipo de archivo no va. Probá con una foto o un video MP4/MOV/WebM.";
  if (isImage && size > MAX_IMAGE_BYTES) return "La imagen pesa más de 10 MB.";
  if (isVideo && size > MAX_VIDEO_BYTES)
    return "El video pesa más de 50 MB. Subilo a YouTube, Instagram o Drive y pegá el link.";
  return null;
}
