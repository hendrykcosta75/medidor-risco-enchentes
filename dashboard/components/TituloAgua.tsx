"use client";

import { memo, useId, useLayoutEffect, useRef, useState } from "react";

const TEXTO = "MEDIDOR DE ENCHENTE";
const PERIODO = 200; // largura de um ciclo da onda, em unidades do SVG
const CRISTA = 14; // altura da crista acima do nível

interface Props {
  /** 0..100. Ignorado em modo "loop". */
  nivelPct?: number;
  modo: "nivel" | "loop" | "cheio";
  /** tamanho da fonte (64px no topo, 96px no carregamento); aceita clamp() */
  fonte: string;
  className?: string;
}

/**
 * Texto como máscara SVG com um pattern de onda rolando de lado e subindo
 * (pen "SVG Text Filling with Water", Lucas Bebber). Por baixo fica uma
 * cópia escura do texto, para ele ser legível vazio.
 */
function TituloAguaBase({ nivelPct = 0, modo, fonte, className }: Props) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const textoRef = useRef<SVGTextElement>(null);
  // caixa das maiúsculas em unidades do SVG (font-size 100); estimativa até medir
  const [caixa, setCaixa] = useState({ x: 0, w: 1598, asc: 73, desc: 0 });

  useLayoutEffect(() => {
    let vivo = true;
    const medir = () => {
      const b = textoRef.current?.getBBox();
      const ctx = document.createElement("canvas").getContext("2d");
      if (!ctx || !b || b.width === 0) return;
      ctx.font = `900 100px ${getComputedStyle(textoRef.current!).fontFamily}`;
      const m = ctx.measureText(TEXTO);
      if (vivo) setCaixa({ x: b.x, w: b.width, asc: m.actualBoundingBoxAscent, desc: Math.max(0, m.actualBoundingBoxDescent) });
    };
    medir();
    document.fonts?.ready.then(medir);
    return () => {
      vivo = false;
    };
  }, []);

  // a água enche o corpo das maiúsculas, da linha de base até o topo
  const topo = -caixa.asc;
  const base = caixa.desc;
  const p = Math.min(100, Math.max(0, nivelPct)) / 100;
  const yNivel = base - (base - topo) * p - CRISTA;
  const yVazio = base + 4;
  const yCheio = topo - CRISTA - 8;

  const pad = 4;
  const altura = caixa.asc + caixa.desc + pad * 2;
  const vb = `${caixa.x - pad} ${topo - pad} ${caixa.w + pad * 2} ${altura}`;

  const estiloNivel =
    modo === "loop"
      ? ({ ["--vazio" as string]: `${yVazio}px`, ["--cheio" as string]: `${yCheio + 10}px` } as React.CSSProperties)
      : {
          transform: `translateY(${modo === "cheio" ? yCheio : yNivel}px)`,
          transition: `transform ${modo === "cheio" ? 900 : 1200}ms cubic-bezier(0.16, 1, 0.3, 1)`,
        };

  const textoProps = {
    x: 0,
    y: 0,
    fontFamily: "var(--font-unbounded)",
    fontWeight: 900,
    fontSize: 100,
    letterSpacing: "0.02em",
  } as const;

  return (
    <svg
      viewBox={vb}
      preserveAspectRatio="xMinYMid meet"
      style={{ height: `calc(${fonte} * ${(altura / 100).toFixed(3)})`, width: "auto", maxWidth: "100%", display: "block", overflow: "visible" }}
      className={className}
      role="img"
      aria-label={modo === "loop" ? "Medidor de enchente, carregando" : `Medidor de enchente, nível ${Math.round(nivelPct)}%`}
    >
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7DD3FC" />
          <stop offset="0.45" stopColor="#38BDF8" />
          <stop offset="1" stopColor="#0369A1" />
        </linearGradient>
        <pattern id={`p${id}`} width={PERIODO} height={600} patternUnits="userSpaceOnUse">
          <path
            d={`M0 ${CRISTA} C ${PERIODO * 0.25} 0, ${PERIODO * 0.25} 0, ${PERIODO * 0.5} ${CRISTA} S ${PERIODO * 0.75} ${CRISTA * 2}, ${PERIODO} ${CRISTA} V 600 H 0 Z`}
            fill={`url(#g${id})`}
          />
          <path
            d={`M0 ${CRISTA} C ${PERIODO * 0.25} 0, ${PERIODO * 0.25} 0, ${PERIODO * 0.5} ${CRISTA} S ${PERIODO * 0.75} ${CRISTA * 2}, ${PERIODO} ${CRISTA}`}
            fill="none"
            stroke="#E0F2FE"
            strokeOpacity="0.75"
            strokeWidth="2.5"
          />
        </pattern>
        <pattern id={`q${id}`} width={PERIODO * 1.6} height={600} patternUnits="userSpaceOnUse">
          <path
            d={`M0 ${CRISTA + 4} C ${PERIODO * 0.4} ${-4}, ${PERIODO * 0.4} ${-4}, ${PERIODO * 0.8} ${CRISTA + 4} S ${PERIODO * 1.2} ${CRISTA * 2 + 12}, ${PERIODO * 1.6} ${CRISTA + 4} V 600 H 0 Z`}
            fill="#075985"
          />
        </pattern>
        <mask id={`m${id}`} maskUnits="userSpaceOnUse" x={caixa.x - 50} y={topo - 80} width={caixa.w + 100} height={altura + 160}>
          <text {...textoProps} fill="#fff">
            {TEXTO}
          </text>
        </mask>
      </defs>

      {/* cópia escura: o título vazio */}
      <text ref={textoRef} {...textoProps} fill={modo === "loop" ? "#6B82A3" : "#1A2B45"} fillOpacity={modo === "loop" ? 0.45 : 1}>
        {TEXTO}
      </text>

      <g mask={`url(#m${id})`}>
        <g className={modo === "loop" ? "encher-loop" : undefined} style={estiloNivel}>
          {/* onda de trás, mais funda e lenta */}
          <rect className="onda-titulo-lenta" x={caixa.x - PERIODO * 2} y={0} width={caixa.w + PERIODO * 4} height={600} fill={`url(#q${id})`} />
          <rect className="onda-titulo" x={caixa.x - PERIODO} y={0} width={caixa.w + PERIODO * 3} height={600} fill={`url(#p${id})`} />
        </g>
      </g>
    </svg>
  );
}

export const TituloAgua = memo(TituloAguaBase);
