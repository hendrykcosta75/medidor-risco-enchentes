import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Unbounded } from "next/font/google";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const unbounded = Unbounded({ variable: "--font-unbounded", subsets: ["latin"], weight: ["800", "900"] });

export const metadata: Metadata = {
  title: "Medidor de Enchente",
  description: "Painel do medidor de risco de enchentes (IC/UFAL)",
};

export const viewport: Viewport = { themeColor: "#050A14" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className={`${geist.variable} ${geistMono.variable} ${unbounded.variable}`}>
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
