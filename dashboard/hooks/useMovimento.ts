"use client";

import { useEffect, useRef, useState } from "react";

export function useReducedMotion() {
  const [reduzir, setReduzir] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const atualizar = () => setReduzir(mq.matches);
    atualizar();
    mq.addEventListener("change", atualizar);
    return () => mq.removeEventListener("change", atualizar);
  }, []);
  return reduzir;
}

/**
 * Mola (rigidez 60, amortecimento 14, massa 1) que chama `aplicar` a cada
 * quadro, sem re-renderizar o React. Física com dt real, para não depender
 * do framerate.
 */
export function useMola(alvo: number, aplicar: (v: number) => void, { rigidez = 60, amortecimento = 14 } = {}) {
  const estado = useRef({ x: alvo, v: 0, raf: 0, ultimo: 0 });
  const aplicarRef = useRef(aplicar);
  aplicarRef.current = aplicar;
  const reduzir = useReducedMotion();

  useEffect(() => {
    const s = estado.current;
    if (reduzir) {
      s.x = alvo;
      s.v = 0;
      aplicarRef.current(alvo);
      return;
    }
    cancelAnimationFrame(s.raf);
    s.ultimo = performance.now();
    const quadro = (agora: number) => {
      const dt = Math.min(0.064, (agora - s.ultimo) / 1000);
      s.ultimo = agora;
      const a = -rigidez * (s.x - alvo) - amortecimento * s.v;
      s.v += a * dt;
      s.x += s.v * dt;
      aplicarRef.current(s.x);
      if (Math.abs(s.x - alvo) > 0.01 || Math.abs(s.v) > 0.01) s.raf = requestAnimationFrame(quadro);
      else aplicarRef.current(alvo);
    };
    s.raf = requestAnimationFrame(quadro);
    return () => cancelAnimationFrame(s.raf);
  }, [alvo, rigidez, amortecimento, reduzir]);
}

/** Conta de um número até outro em 600 ms com a curva do painel. */
export function useContagem(alvo: number, aplicar: (v: number) => void, duracao = 600) {
  const atual = useRef(alvo);
  const aplicarRef = useRef(aplicar);
  aplicarRef.current = aplicar;
  const reduzir = useReducedMotion();

  useEffect(() => {
    const de = atual.current;
    if (reduzir || de === alvo) {
      atual.current = alvo;
      aplicarRef.current(alvo);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const quadro = (agora: number) => {
      const t = Math.min(1, (agora - t0) / duracao);
      // aproximação de cubic-bezier(0.16, 1, 0.3, 1): expo out
      const e = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      atual.current = de + (alvo - de) * e;
      aplicarRef.current(atual.current);
      if (t < 1) raf = requestAnimationFrame(quadro);
    };
    raf = requestAnimationFrame(quadro);
    return () => cancelAnimationFrame(raf);
  }, [alvo, duracao, reduzir]);
}
