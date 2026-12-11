import "server-only";

export function isAdminKey(key: string | null | undefined): boolean {
  const expected = process.env.ADMIN_KEY;
  return !!expected && !!key && key === expected;
}
