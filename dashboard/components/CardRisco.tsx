"use client";

import { memo, useRef } from "react";
import { FAIXAS, parcelaChuva } from "@/lib/faixas";
import type { Faixa } from "@/lib/protocolo";
import { useContagem } from "@/hooks/useMovimento";

const C = 200; // centro do viewBox 400×400
const R = 184;
const ESPESSURA = 18;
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
    <div className="relative h-full">
      {/* halo da cor da faixa atrás do card */}
      <div
        className="pointer-events-none absolute -inset-16 rounded-[64px] transition-[background] duration-[400ms] ease-agua"
        style={{ background: `radial-gradient(closest-side, color-mix(in srgb, ${info.cor} 18%, transparent), transparent)` }}
        aria-hidden
      />
      <section className="card-vidro flex h-full flex-col items-center p-[clamp(18px,2.1vw,40px)]" aria-label="Risco de enchente">
        <h2 className="rotulo self-start">Risco de enchente</h2>

        <div className="leitura relative my-auto aspect-square w-full max-w-[min(100%,62vh)] [container-type:inline-size]">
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
                    stroke: aceso ? FAIXAS[f].cor : "rgb(148 190 255 / 0.10)",
                    filter: aceso ? `drop-shadow(0 0 24px color-mix(in srgb, ${FAIXAS[f].cor} 50%, transparent))` : "none",
                    transition: "stroke 400ms cubic-bezier(0.16,1,0.3,1), filter 400ms cubic-bezier(0.16,1,0.3,1)",
                  }}
                />
              );
            })}
            {/* número de cada faixa, discreto, do lado de fora do anel */}
            {ARCOS.map((_, i) => {
              const a = ((-90 + i * 60 + 30) * Math.PI) / 180;
              const r = R + 30;
              const aceso = i + 1 === faixa;
              return (
                <text
                  key={i}
                  x={(C + r * Math.cos(a)).toFixed(2)}
                  y={(C + r * Math.sin(a)).toFixed(2)}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontFamily="var(--font-geist-mono)"
                  fontSize="13"
                  fill={aceso ? FAIXAS[faixa].cor : "#6B82A3"}
                  style={{ transition: "fill 400ms" }}
                >
                  {i + 1}
                </text>
              );
            })}
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <p
              className="font-display tabular leading-none"
              style={{
                fontWeight: 800,
                fontSize: "min(160px, 27cqw)",
                letterSpacing: "-0.04em",
                color: info.cor,
                transition: "color 400ms cubic-bezier(0.16,1,0.3,1)",
              }}
              aria-live="polite"
              aria-label={`Risco ${indice}%`}
            >
              <span ref={numeroRef} />
              <span className="text-[0.38em] tracking-normal">%</span>
            </p>
            <p
              className="mt-[3cqw] font-semibold uppercase"
              style={{
                fontSize: "clamp(11px, 4.6cqw, 28px)",
                letterSpacing: "0.14em",
                color: info.cor,
                transition: "color 400ms cubic-bezier(0.16,1,0.3,1)",
              }}
            >
              {info.nome}
            </p>
            <p className="mt-[2.5cqw] text-[clamp(11px,3cqw,18px)] text-texto-2">
              nível <span className="font-mono tabular text-texto">{nivelPct}</span> + chuva{" "}
              <span className="font-mono tabular text-texto">{parcelaChuva(chuvaPct)}</span>
            </p>
          </div>
        </div>

        <p className="meta self-start">
          faixa {faixa} de 6 · LED {info.led}
        </p>
      </section>
    </div>
  );
}

export const CardRisco = memo(CardRiscoBase);
