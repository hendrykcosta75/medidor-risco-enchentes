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
    (espuma ? `<path d='${d}' fill='none' stroke='%23E0F2FE' stroke-opacity='0.85' stroke-width='2'/>` : "") +
    `</svg>`;
  return `url("data:image/svg+xml;utf8,${svg.replace(/#/g, "%23")}")`;
};

const ONDA_FUNDO = onda("#075985", 1, 420, 36);
const ONDA_MEIO = onda("#7DD3FC", 0.45, 300, 32);
const ONDA_FRENTE = onda("#38BDF8", 1, 240, 28, true);

// Até onde a água pode subir dentro do tanque: 20 cm (100%) fica a 88% da
// altura, sobra um respiro acima da marca de transbordo.
const TOPO_100 = 0.88;
const MARCAS_CM = [5, 10, 15, 20];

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
    <section className="card-vidro flex h-full flex-col" aria-label="Nível do rio">
      <header className="leitura relative z-10 px-[clamp(18px,2.1vw,40px)] pt-[clamp(18px,2.1vw,40px)]">
        <h2 className="rotulo">Nível do rio</h2>
        <p className="valor mt-4 text-agua">
          {fmt1(nivelCm)}
          <span className="ml-2 text-[0.5em] text-texto-2">cm</span>
        </p>
        <p className="mt-3 text-[clamp(12px,0.95vw,18px)] text-texto-2">
          <span className="font-mono tabular">{fmt2(volumeL)} L</span> no reservatório ·{" "}
          <span className="font-mono tabular">{nivelPct}%</span> da altura
        </p>
      </header>

      {/* tanque: a água enche da base até nivel_pct */}
      <div className="relative mt-6 flex-1">
        <div ref={aguaRef} className="leitura absolute inset-x-0 bottom-0">
          <div className="onda onda-3" style={{ backgroundImage: ONDA_FUNDO, bottom: "calc(100% + 6px)" }} />
          <div className="onda onda-2" style={{ backgroundImage: ONDA_MEIO, bottom: "calc(100% + 2px)" }} />
          <div className="onda onda-1" style={{ backgroundImage: ONDA_FRENTE }} />
          <div className="absolute inset-0" style={{ background: "linear-gradient(#38BDF8 0%, #0EA5E9 18%, #075985 100%)" }} />
          {/* reflexo suave para dar volume */}
          <div
            className="absolute inset-0"
            style={{ background: "radial-gradient(120% 60% at 30% 0%, rgb(224 242 254 / 0.18), transparent 60%)" }}
          />
        </div>

        {/* régua em cm, por cima da água */}
        <div
          className="pointer-events-none absolute bottom-0 right-6 w-[104px] rounded-t-2xl"
          style={{ top: `${(1 - TOPO_100) * 100 - 4}%`, background: "linear-gradient(90deg, transparent, rgb(5 10 20 / 0.38))" }}
          aria-hidden
        />
        <div className="pointer-events-none absolute inset-y-0 right-9 w-24" aria-hidden>
          {MARCAS_CM.map((cm) => {
            const pos = (cm / CONFIG.alturaMaximaCm) * TOPO_100 * 100;
            const transbordo = cm === CONFIG.alturaMaximaCm;
            return (
              <div key={cm} className="absolute right-0 flex items-center gap-3" style={{ bottom: `${pos}%`, transform: "translateY(50%)" }}>
                <span
                  className={`meta tabular ${transbordo ? "!text-[#FDA4AF]" : "!text-texto"}`}
                  style={{ textShadow: "0 1px 3px rgb(5 10 20 / 0.9)" }}
                >
                  {cm} cm
                </span>
                <span className={`block h-px ${transbordo ? "w-6 bg-[#FDA4AF]" : "w-4 bg-texto/70"}`} />
              </div>
            );
          })}
          {[2.5, 7.5, 12.5, 17.5].map((cm) => (
            <span
              key={cm}
              className="absolute right-0 block h-px w-2 bg-texto/40"
              style={{ bottom: `${(cm / CONFIG.alturaMaximaCm) * TOPO_100 * 100}%` }}
            />
          ))}
        </div>
        {/* marca de transbordo atravessando o tanque */}
        <div
          className="pointer-events-none absolute inset-x-0 flex items-center"
          style={{ bottom: `${TOPO_100 * 100}%` }}
          aria-hidden
        >
          <span className="ml-[clamp(18px,2.1vw,40px)] mr-40 h-0 flex-1 border-t border-dashed border-[#FDA4AF]/60" />
        </div>
        <span
          className="meta pointer-events-none absolute left-[clamp(18px,2.1vw,40px)] !text-[#FDA4AF]"
          style={{ bottom: `calc(${TOPO_100 * 100}% + 8px)` }}
        >
          transbordo
        </span>
      </div>
    </section>
  );
}

export const CardRio = memo(CardRioBase);
