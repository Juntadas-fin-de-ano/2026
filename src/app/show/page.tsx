import { Suspense } from "react";
import type { Metadata } from "next";
import { KeyGate } from "@/components/shared/KeyGate";
import { Loading } from "@/components/shared/Screens";
import { ShowApp } from "@/components/show/ShowApp";

export const metadata: Metadata = { title: "La Gala · Los Premios", robots: { index: false } };

export default function ShowPage({ searchParams }: PageProps<"/show">) {
  return (
    <Suspense fallback={<Loading label="Encendiendo los reflectores…" />}>
      <KeyGate searchParams={searchParams}>{(key) => <ShowApp adminKey={key} />}</KeyGate>
    </Suspense>
  );
}
