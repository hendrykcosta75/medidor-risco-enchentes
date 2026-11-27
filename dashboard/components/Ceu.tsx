"use client";

import { memo } from "react";
import { FAIXAS } from "@/lib/faixas";
import type { Faixa } from "@/lib/protocolo";

// nuvens atravessando o céu devagar, por trás dos cartões (aparecem nas
// margens e nos vãos sem cobrir o texto do topo); atraso negativo para já
// começarem espalhadas
const NUVENS = [
  { topo: "14%", largura: 240, duracao: 150, atraso: -20, opacidade: 0.6 },
  { topo: "42%", largura: 160, duracao: 120, atraso: -75, opacidade: 0.45 },
  { topo: "70%", largura: 300, duracao: 200, atraso: -120, opacidade: 0.5 },
];

/**
 * O fundo da tela é o céu: limpo nas faixas 1 e 2, nublado na 3 e na 4,
 * tempestade na 5 e na 6. Gradiente não anima, então os três ficam
 * empilhados e só a opacidade troca.
 */
function CeuBase({ faixa }: { faixa: Faixa | null }) {
  const clima = faixa ? FAIXAS[faixa].ceu : "limpo";
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      {(["limpo", "nublado", "tempestade"] as const).map((c) => (
        <div
          key={c}
          className={`ceu-${c} absolute inset-0 transition-opacity duration-[1500ms] ease-agua`}
          style={{ opacity: c === clima ? 1 : 0 }}
        />
      ))}
      <div
        className="absolute inset-0 transition-[filter] duration-[1500ms]"
        style={{ filter: clima === "tempestade" ? "brightness(0.55) saturate(0.6)" : clima === "nublado" ? "brightness(0.9) saturate(0.7)" : "none" }}
      >
        {NUVENS.map((n, i) => (
          <div
            key={i}
            className="nuvem"
            style={{
              top: n.topo,
              left: 0,
              width: n.largura,
              height: n.largura * 0.7,
              opacity: n.opacidade,
              animationDuration: `${n.duracao}s`,
              animationDelay: `${n.atraso}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

export const Ceu = memo(CeuBase);
