import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

// O backend é Python (dashboard/backend, FastAPI em 127.0.0.1:8787). O Next só
// serve a interface e repassa /api/* para ele, então o navegador fala com a
// mesma origem e não precisa de CORS. O WebSocket do Arduino vai direto para a
// 8787 (lib/bridge/cliente.ts).
const BACKEND = process.env.BACKEND_URL ?? `http://127.0.0.1:${process.env.WS_PORTA ?? 8787}`;

// O `next dev` usa uma pasta própria, para um `next build` rodado ao mesmo
// tempo não apagar os arquivos do servidor de desenvolvimento (CSS em 404).
export default function config(phase: string): NextConfig {
  return {
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next",
    // a imagem Docker roda o servidor enxuto de .next/standalone (só no build dela)
    output: process.env.NEXT_STANDALONE === "1" ? "standalone" : undefined,
    compress: false, // o stream da aba IA (SSE) passa sem esperar o fim
    async rewrites() {
      return [{ source: "/api/:caminho*", destination: `${BACKEND}/api/:caminho*` }];
    },
  };
}
