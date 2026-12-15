import { Suspense } from "react";
import type { Metadata } from "next";
import { KeyGate } from "@/components/shared/KeyGate";
import { Loading } from "@/components/shared/Screens";
import { AmigoGala } from "@/components/amigo/AmigoGala";

export const metadata: Metadata = { title: "Amigo invisible · La gala", robots: { index: false } };

export default function AmigoGalaPage({ searchParams }: PageProps<"/amigo/gala">) {
  return (
    <Suspense fallback={<Loading label="Envolviendo los regalos…" />}>
      <KeyGate searchParams={searchParams}>{(key) => <AmigoGala adminKey={key} />}</KeyGate>
    </Suspense>
  );
}
