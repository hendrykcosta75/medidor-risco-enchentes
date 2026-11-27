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

const ONDA_FUNDO = onda("#0284C7", 1, 420, 36);
const ONDA_MEIO = onda("#7DD3FC", 0.55, 300, 32);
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

function Marcas({ claro }: { claro: boolean }) {
  return (
    <>
      {MARCAS_CM.slice(1, -1).map((cm) => (
        <span
          key={cm}
          className={`absolute right-6 font-mono text-[12px] tabular 2xl:right-8 2xl:text-[14px] ${claro ? "text-white/90" : "text-texto-3"}`}
          style={{ bottom: `calc(${pos(cm)}% + 6px)` }}
        >
          {cm} cm
        </span>
      ))}
      <span
        className={`absolute right-[104px] text-[13px] font-medium tabular 2xl:right-[124px] 2xl:text-[15px] ${claro ? "text-white" : "text-[#B91C1C]"}`}
        style={{ bottom: `calc(${pos(CONFIG.alturaMaximaCm)}% + 8px)` }}
      >
        Transbordo · 20 cm
      </span>
    </>
  );
}

function CardRioBase({ nivelCm, nivelPct, volumeL }: Props) {
  const aguaRef = useRef<HTMLDivElement>(null);
  const claroRef = useRef<HTMLDivElement>(null);

  useMola(nivelPct, (v) => {
    const h = Math.max(0, Math.min(104, v)) * TOPO_100;
    if (aguaRef.current) aguaRef.current.style.height = `${h}%`;
    // as marcas que ficam embaixo d'água viram brancas
    if (claroRef.current) claroRef.current.style.clipPath = `inset(${100 - h}% 0 0 0)`;
  });

  return (
    <section className="card h-full" aria-label="Nível do rio">
      {/* régua: linhas de grade no card inteiro */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {MARCAS_CM.slice(1, -1).map((cm) => (
          <div key={cm} className="absolute inset-x-0 h-px bg-texto/[0.07]" style={{ bottom: `${pos(cm)}%` }} />
        ))}
      </div>

      {/* a casa na margem: quando a água chega nela, é transbordo */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icones/house.png"
        alt=""
        aria-hidden
        className="pointer-events-none absolute right-5 w-[72px] 2xl:right-6 2xl:w-[88px]"
        style={{ bottom: `calc(${pos(CONFIG.alturaMaximaCm)}% - 6px)` }}
      />

      {/* o card é o reservatório: a água sobe da base até nivel_pct */}
      <div ref={aguaRef} className="leitura absolute inset-x-0 bottom-0">
        <div className="onda onda-3" style={{ backgroundImage: ONDA_FUNDO, bottom: "calc(100% + 4px)" }} />
        <div className="onda onda-2" style={{ backgroundImage: ONDA_MEIO, bottom: "calc(100% + 2px)" }} />
        <div className="onda onda-1" style={{ backgroundImage: ONDA_FRENTE }} />
        <div className="absolute inset-0" style={{ background: "linear-gradient(#38BDF8, #0EA5E9 25%, #0369A1)" }} />
      </div>

      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute inset-x-0 border-t-2 border-dashed border-[#DC2626]/60" style={{ bottom: `${pos(CONFIG.alturaMaximaCm)}%` }} />
        <Marcas claro={false} />
      </div>
      <div ref={claroRef} className="pointer-events-none absolute inset-0" style={{ clipPath: "inset(100% 0 0 0)" }} aria-hidden>
        <Marcas claro />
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
