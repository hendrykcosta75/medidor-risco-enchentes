"use client";

import { memo, useRef } from "react";
import { FAIXAS, parcelaChuva } from "@/lib/faixas";
import type { Faixa } from "@/lib/protocolo";
import { useContagem } from "@/hooks/useMovimento";

const C = 200; // centro do viewBox 400×400
const R = 184;
const ESPESSURA = 14;
const FOLGA = 4; // graus entre segmentos

function arco(i: number) {
  const ini = ((-90 + i * 60 + FOLGA / 2) * Math.PI) / 180;
  const fim = ((-90 + (i + 1) * 60 - FOLGA / 2) * Math.PI) / 180;
  const p = (a: number) => `${(C + R * Math.cos(a)).toFixed(2)} ${(C + R * Math.sin(a)).toFixed(2)}`;
  return `M ${p(ini)} A ${R} ${R} 0 0 1 ${p(fim)}`;
}
const ARCOS = Array.from({ length: 6 }, (_, i) => arco(i));

interface Props {
  indice: number;
  faixa: Faixa;
  nivelPct: number;
  chuvaPct: number;
}

function CardRiscoBase({ indice, faixa, nivelPct, chuvaPct }: Props) {
  const numeroRef = useRef<HTMLSpanElement>(null);
  const info = FAIXAS[faixa];

  useContagem(indice, (v) => {
    if (numeroRef.current) numeroRef.current.textContent = String(Math.round(v));
  });

  return (
    <section className="card flex h-full flex-col p-6 2xl:p-8" aria-label="Risco de enchente">
      <div className="flex items-baseline justify-between">
        <h2 className="rotulo">Risco de enchente</h2>
        <p className="meta hidden xl:block">
          Faixa {faixa} de 6 · LED {info.led}
        </p>
      </div>

      <div className="leitura relative mx-auto my-auto aspect-square w-full max-w-[min(100%,60vh)] [container-type:inline-size]">
        <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          {ARCOS.map((d, i) => {
            const f = (i + 1) as Faixa;
            const aceso = f === faixa;
            return (
              <path
                key={i}
                d={d}
                fill="none"
                strokeWidth={ESPESSURA}
                strokeLinecap="butt"
                className={aceso && f === 6 ? "pisca-led" : undefined}
                style={{
                  stroke: aceso ? FAIXAS[f].cor : "rgb(255 255 255 / 0.07)",
                  transition: "stroke 400ms cubic-bezier(0.16,1,0.3,1)",
                }}
              />
            );
          })}
          {/* número de cada faixa, como as marcas de um eixo */}
          {ARCOS.map((_, i) => {
            const a = ((-90 + i * 60 + 30) * Math.PI) / 180;
            const r = R + 26;
            const aceso = i + 1 === faixa;
            return (
              <text
                key={i}
                x={(C + r * Math.cos(a)).toFixed(2)}
                y={(C + r * Math.sin(a)).toFixed(2)}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily="var(--font-geist-mono)"
                fontSize="12"
                fill={aceso ? "#F4F4F5" : "#52525B"}
              >
                {i + 1}
              </text>
            );
          })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <p
            className="tabular font-semibold leading-none text-texto"
            style={{ fontSize: "min(144px, 26cqw)", letterSpacing: "-0.04em" }}
            aria-live="polite"
            aria-label={`Risco ${indice}%`}
          >
            <span ref={numeroRef} />
            <span className="ml-[0.04em] text-[0.36em] font-normal tracking-normal text-texto-3">%</span>
          </p>
          <p className="mt-[4cqw] flex items-center gap-2 font-medium" style={{ fontSize: "clamp(14px, 4.4cqw, 26px)" }}>
            <span className="h-2 w-2 rounded-full" style={{ background: info.cor }} aria-hidden />
            <span style={{ color: info.cor, transition: "color 400ms cubic-bezier(0.16,1,0.3,1)" }}>{info.nome}</span>
          </p>
          <p className="mt-[2cqw] tabular text-texto-3" style={{ fontSize: "clamp(12px, 3cqw, 17px)" }}>
            nível <span className="text-texto-2">{nivelPct}</span> + chuva <span className="text-texto-2">{parcelaChuva(chuvaPct)}</span>
          </p>
        </div>
      </div>
    </section>
  );
}

export const CardRisco = memo(CardRiscoBase);
