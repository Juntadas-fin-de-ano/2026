export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\.|^m\./, "");
    if (host === "youtu.be") return u.pathname.slice(1).split("/")[0] || null;
    if (host === "youtube.com" || host === "music.youtube.com") {
      if (u.pathname === "/watch") return u.searchParams.get("v");
      const m = u.pathname.match(/^\/(shorts|embed|live)\/([^/?]+)/);
      if (m) return m[2];
    }
  } catch {}
  return null;
}

export function driveId(url: string): string | null {
  try {
    const u = new URL(url);
    if (!u.hostname.endsWith("drive.google.com")) return null;
    const m = u.pathname.match(/\/file\/d\/([^/]+)/);
    if (m) return m[1];
    return u.searchParams.get("id");
  } catch {}
  return null;
}

export type LinkKind = "youtube" | "drive" | "instagram" | "other";

export function linkKind(url: string): LinkKind {
  if (youtubeId(url)) return "youtube";
  if (driveId(url)) return "drive";
  try {
    if (new URL(url).hostname.includes("instagram.com")) return "instagram";
  } catch {}
  return "other";
}

export function isValidUrl(s: string): boolean {
  try {
    const u = new URL(s.trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export function prettyHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
