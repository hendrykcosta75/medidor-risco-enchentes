"use client";

import { memo, useEffect, useRef } from "react";
import type { Faixa } from "@/lib/protocolo";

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

export const Vinheta = memo(VinhetaBase);
