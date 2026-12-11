import type { Metadata, Viewport } from "next";
import { Bodoni_Moda, Bricolage_Grotesque } from "next/font/google";
import "./globals.css";

const bodoni = Bodoni_Moda({
  variable: "--font-bodoni",
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
});

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Los Premios 2026",
  description: "La gala más importante del año. Bueno, de nuestro grupo.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b0906",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-AR" className={`${bodoni.variable} ${bricolage.variable} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
