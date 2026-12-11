import { Suspense } from "react";
import type { Metadata } from "next";
import { KeyGate } from "@/components/shared/KeyGate";
import { Loading } from "@/components/shared/Screens";
import { ControlApp } from "@/components/control/ControlApp";

export const metadata: Metadata = { title: "Control · Los Premios", robots: { index: false } };

export default function ControlPage({ searchParams }: PageProps<"/control">) {
  return (
    <Suspense fallback={<Loading />}>
      <KeyGate searchParams={searchParams}>{(key) => <ControlApp adminKey={key} />}</KeyGate>
    </Suspense>
  );
}
