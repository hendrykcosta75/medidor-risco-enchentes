"use client";

import { memo, useEffect, useRef, useState } from "react";
import { FAIXAS } from "@/lib/faixas";
import type { Faixa } from "@/lib/protocolo";

const TITULO: Partial<Record<Faixa, string>> = { 4: "Alerta", 5: "Perigo", 6: "Transbordo" };
const FRASE: Partial<Record<Faixa, string>> = {
  4: "o rio está subindo",
  5: "risco alto de enchente",
  6: "o reservatório transbordou",
};

/** Bipe de 2 kHz no ritmo do LED (300 ms ligado, 300 ms desligado). */
function useAlarme(ligado: boolean) {
  const ctxRef = useRef<AudioContext | null>(null);
  useEffect(() => {
    if (!ligado) return;
    const ctx = (ctxRef.current ??= new AudioContext());
    ctx.resume();
    const osc = ctx.createOscillator();
    const ganho = ctx.createGain();
    osc.frequency.value = 2000;
    osc.type = "square";
    ganho.gain.value = 0;
    osc.connect(ganho).connect(ctx.destination);
    osc.start();
    let aceso = false;
    const id = setInterval(() => {
      aceso = !aceso;
      ganho.gain.setTargetAtTime(aceso ? 0.04 : 0, ctx.currentTime, 0.005);
    }, 300);
    return () => {
      clearInterval(id);
      osc.stop();
      osc.disconnect();
    };
  }, [ligado]);
}

/** Vinheta vermelha da faixa 6, pulsando a cada 300 ms como o LED, e o bipe opcional. */
function VinhetaBase({ faixa, som }: { faixa: Faixa | null; som: boolean }) {
  useAlarme(som && faixa === 6);
  return (
    <div
      className={`pointer-events-none fixed inset-0 z-30 transition-opacity duration-[600ms] ease-agua ${faixa === 6 ? "opacity-100" : "opacity-0"}`}
      aria-hidden
    >
      <div className="vinheta-transbordo absolute inset-0" />
    </div>
  );
}

/** Aviso das faixas 4, 5 e 6, no topo. Ao descer de faixa ele some com fade. */
function AvisoBase({ faixa, indice }: { faixa: Faixa | null; indice: number }) {
  const ativo = faixa !== null && faixa >= 4;
  // guarda o último aviso para ele sumir com fade ao descer de faixa
  const [ultimo, setUltimo] = useState<{ faixa: Faixa; indice: number } | null>(null);
  useEffect(() => {
    if (ativo) setUltimo({ faixa: faixa!, indice });
  }, [ativo, faixa, indice]);

  const mostrado = ativo ? { faixa: faixa!, indice } : ultimo;
  const info = mostrado ? FAIXAS[mostrado.faixa] : null;

  return (
    <div
      role="alert"
      className={`transition-opacity duration-[600ms] ease-agua ${ativo ? "opacity-100" : "opacity-0"}`}
    >
      {info && mostrado && (
        <p className="flex items-center gap-2 whitespace-nowrap text-[15px] 2xl:text-[18px]" title={FRASE[mostrado.faixa]}>
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full 2xl:h-2 2xl:w-2 ${mostrado.faixa === 6 ? "pisca-led" : ""}`}
            style={{ background: info.cor }}
            aria-hidden
          />
          <span className="font-medium" style={{ color: info.cor }}>
            {TITULO[mostrado.faixa]}
          </span>
          <span className="text-texto-2">
            risco <span className="tabular text-texto">{mostrado.indice}%</span>
            <span className="hidden xl:inline">, {FRASE[mostrado.faixa]}</span>
          </span>
        </p>
      )}
    </div>
  );
}

export const Vinheta = memo(VinhetaBase);
export const Aviso = memo(AvisoBase);
