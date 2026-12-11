import type { ReactNode } from "react";
import { isAdminKey } from "@/lib/adminAuth";
import { Denied } from "./Screens";

type SP = Promise<Record<string, string | string[] | undefined>>;

/** Lee ?key= y solo renderiza los hijos si coincide con ADMIN_KEY. */
export async function KeyGate({
  searchParams,
  children,
}: {
  searchParams: SP;
  children: (key: string) => ReactNode;
}) {
  const raw = (await searchParams).key;
  const key = Array.isArray(raw) ? raw[0] : raw;
  if (!key || !isAdminKey(key)) return <Denied />;
  return <>{children(key)}</>;
}
