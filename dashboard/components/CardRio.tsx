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

// 20 cm (100%) fica a 88% da altura do tanque; sobra um respiro acima.
const TOPO_100 = 0.88;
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
    <section className="card flex h-full flex-col p-6 2xl:p-8" aria-label="Nível do rio">
      <header className="leitura">
        <h2 className="rotulo">Nível do rio</h2>
        <p className="valor mt-3">
          {fmt1(nivelCm)}
          <span className="ml-2 text-[0.42em] font-normal tracking-normal text-texto-3">cm</span>
        </p>
        <p className="meta mt-2">
          {fmt2(volumeL)} L no reservatório · {nivelPct}% da altura
        </p>
      </header>

      {/* tanque à esquerda, eixo em cm à direita */}
      <div className="mt-6 grid min-h-0 flex-1 grid-cols-[1fr_48px] gap-3 2xl:mt-8">
        <div className="relative overflow-hidden rounded-lg border border-borda bg-white/[0.02]">
          <div ref={aguaRef} className="leitura absolute inset-x-0 bottom-0">
            <div className="onda onda-3" style={{ backgroundImage: ONDA_FUNDO, bottom: "calc(100% + 4px)" }} />
            <div className="onda onda-2" style={{ backgroundImage: ONDA_MEIO, bottom: "calc(100% + 2px)" }} />
            <div className="onda onda-1" style={{ backgroundImage: ONDA_FRENTE }} />
            <div className="absolute inset-0" style={{ background: "linear-gradient(#38BDF8, #0284C7 35%, #075985)" }} />
          </div>

          {/* linhas de grade por cima da água */}
          {MARCAS_CM.slice(1, -1).map((cm) => (
            <div key={cm} className="pointer-events-none absolute inset-x-0 h-px bg-white/[0.08]" style={{ bottom: `${pos(cm)}%` }} aria-hidden />
          ))}
          <div
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[#EF4444]/70"
            style={{ bottom: `${pos(CONFIG.alturaMaximaCm)}%` }}
            aria-hidden
          />
          <span className="meta pointer-events-none absolute left-3 !text-[#F87171]" style={{ bottom: `calc(${pos(CONFIG.alturaMaximaCm)}% + 6px)` }}>
            Transbordo
          </span>
        </div>

        <div className="relative" aria-hidden>
          {MARCAS_CM.map((cm) => (
            <span
              key={cm}
              className={`absolute left-0 whitespace-nowrap font-mono text-[12px] tabular 2xl:text-[13px] ${cm === CONFIG.alturaMaximaCm ? "text-[#F87171]" : "text-texto-3"}`}
              style={{ bottom: `${pos(cm)}%`, transform: cm === 0 ? "none" : "translateY(50%)" }}
            >
              {cm} cm
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

export const CardRio = memo(CardRioBase);
