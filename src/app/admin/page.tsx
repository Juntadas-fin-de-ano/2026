import { Suspense } from "react";
import type { Metadata } from "next";
import { KeyGate } from "@/components/shared/KeyGate";
import { Loading } from "@/components/shared/Screens";
import { AdminApp } from "@/components/admin/AdminApp";

export const metadata: Metadata = { title: "Admin · Los Premios", robots: { index: false } };

export default function AdminPage({ searchParams }: PageProps<"/admin">) {
  return (
    <Suspense fallback={<Loading />}>
      <KeyGate searchParams={searchParams}>{(key) => <AdminApp adminKey={key} />}</KeyGate>
    </Suspense>
  );
}
