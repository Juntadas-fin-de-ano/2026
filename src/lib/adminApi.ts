"use client";

export async function adminCall(adminKey: string, body: Record<string, unknown>): Promise<void> {
  const res = await fetch("/api/admin", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-admin-key": adminKey },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json.error ?? `Error ${res.status}`);
  }
}
