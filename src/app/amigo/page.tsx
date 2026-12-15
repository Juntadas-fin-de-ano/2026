import type { Metadata } from "next";
import { AmigoApp } from "@/components/amigo/AmigoApp";

export const metadata: Metadata = { title: "Amigo invisible", robots: { index: false } };

export default function AmigoPage() {
  return <AmigoApp />;
}
