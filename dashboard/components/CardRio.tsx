"use client";

import { memo, useRef } from "react";
import { CONFIG, fmt1, fmt2 } from "@/lib/faixas";
import { useMola } from "@/hooks/useMovimento";

const onda = (cor: string, opacidade: number, w: number, h: number, espuma = false) => {
  const m = h / 2;
  const d = `M0 ${m} C${w / 4} 0 ${w / 4} 0 ${w / 2} ${m} S${(w * 3) / 4} ${h} ${w} ${m}`;
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>` +
    `<path d='${d} V${h} H0Z' fill='${cor}' fill-opacity='${opacidade}'/>` +
    (espuma ? `<path d='${d}' fill='none' stroke='#E0F2FE' stroke-opacity='0.7' stroke-width='1.5'/>` : "") +
    `</svg>`;
  return `url("data:image/svg+xml;utf8,${svg.replace(/#/g, "%23")}")`;
};

const ONDA_FUNDO = onda("#075985", 1, 420, 36);
const ONDA_MEIO = onda("#7DD3FC", 0.35, 300, 32);
const ONDA_FRENTE = onda("#38BDF8", 1, 240, 28, true);

// 20 cm (100%) fica a 70% da altura do card: sobra uma faixa livre entre
// o cabeçalho e o transbordo, e o texto continua legível com o rio cheio.
const TOPO_100 = 0.7;
const MARCAS_CM = [0, 5, 10, 15, 20];
const pos = (cm: number) => (cm / CONFIG.alturaMaximaCm) * TOPO_100 * 100;

interface Props {
  nivelCm: number;
  nivelPct: number;
  volumeL: number;
}

function CardRioBase({ nivelCm, nivelPct, volumeL }: Props) {
  const aguaRef = useRef<HTMLDivElement>(null);

  useMola(nivelPct, (v) => {
    if (aguaRef.current) aguaRef.current.style.height = `${Math.max(0, Math.min(104, v)) * TOPO_100}%`;
  });

  return (
    <section className="card h-full" aria-label="Nível do rio">
      {/* o card é o reservatório: a água sobe da base até nivel_pct */}
      <div ref={aguaRef} className="leitura absolute inset-x-0 bottom-0">
        <div className="onda onda-3" style={{ backgroundImage: ONDA_FUNDO, bottom: "calc(100% + 4px)" }} />
        <div className="onda onda-2" style={{ backgroundImage: ONDA_MEIO, bottom: "calc(100% + 2px)" }} />
        <div className="onda onda-1" style={{ backgroundImage: ONDA_FRENTE }} />
        <div className="absolute inset-0" style={{ background: "linear-gradient(#38BDF8, #0284C7 30%, #075985)" }} />
      </div>

      {/* régua: linhas de grade no card inteiro e a marca em cm à direita */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {MARCAS_CM.slice(1, -1).map((cm) => (
          <div key={cm} className="absolute inset-x-0 h-px bg-white/[0.10]" style={{ bottom: `${pos(cm)}%` }} />
        ))}
        <div className="absolute inset-x-0 border-t border-dashed border-[#EF4444]/70" style={{ bottom: `${pos(CONFIG.alturaMaximaCm)}%` }} />
        {MARCAS_CM.slice(1).map((cm) => {
          const transbordo = cm === CONFIG.alturaMaximaCm;
          return (
            <span
              key={cm}
              className={`absolute right-6 font-mono text-[12px] tabular 2xl:right-8 2xl:text-[13px] ${transbordo ? "text-[#F87171]" : "text-texto/80"}`}
              style={{ bottom: `calc(${pos(cm)}% + 6px)`, textShadow: "0 1px 2px rgb(5 10 20 / 0.6)" }}
            >
              {transbordo ? "Transbordo · 20 cm" : `${cm} cm`}
            </span>
          );
        })}
      </div>

      <header className="leitura relative p-6 2xl:p-8">
        <h2 className="rotulo">Nível do rio</h2>
        <p className="valor mt-3">
          {fmt1(nivelCm)}
          <span className="ml-2 text-[0.42em] font-normal tracking-normal text-texto-3">cm</span>
        </p>
        <p className="meta mt-2">
          {fmt2(volumeL)} L no reservatório · {nivelPct}% da altura
        </p>
      </header>
    </section>
  );
}

export const CardRio = memo(CardRioBase);
