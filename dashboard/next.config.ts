import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

// O `next dev` usa uma pasta própria, para um `next build` rodado ao mesmo
// tempo não apagar os arquivos do servidor de desenvolvimento (CSS em 404).
export default function config(phase: string): NextConfig {
  return {
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next",
  };
}
