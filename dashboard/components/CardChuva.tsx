"use client";

import { memo, useEffect, useRef } from "react";
import { nomeChuva, parcelaChuva } from "@/lib/faixas";
import { useReducedMotion } from "@/hooks/useMovimento";

// Canvas de chuva inspirado no pen "Rain" de Caleb Miller: object pooling,
// física com dt real (independe do framerate) e hi-DPI. Sem mouse.

interface Gota {
  x: number;
  y: number;
  vx: number;
  vy: number;
  perto: boolean;
}
interface Respingo {
  x: number;
  y: number;
  vx: number;
  vy: number;
  vida: number;
}

const GRAVIDADE = 1800; // px/s² dos respingos
const COR = "165, 180, 252"; // #A5B4FC

function ChuvaCanvas({ chuvaPct }: { chuvaPct: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const intensidade = useRef(chuvaPct / 100);
  const reduzir = useReducedMotion();
  const reduzirRef = useRef(reduzir);
  intensidade.current = chuvaPct / 100;
  reduzirRef.current = reduzir;

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    let w = 0;
    let h = 0;
    const ajustar = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    ajustar();
    const ro = new ResizeObserver(ajustar);
    ro.observe(canvas);

    // pools: os objetos são reaproveitados, nada é criado por quadro
    const gotas: Gota[] = [];
    const livresG: Gota[] = [];
    const respingos: Respingo[] = [];
    const livresR: Respingo[] = [];
    let acumulado = 0;
    let p = intensidade.current; // intensidade suavizada
    let t = 0;
    let ultimo = performance.now();
    let raf = 0;

    const quadro = (agora: number) => {
      const dt = Math.min(0.05, (agora - ultimo) / 1000);
      ultimo = agora;
      t += dt;
      p += (intensidade.current - p) * Math.min(1, dt * 1.5);
      const lento = reduzirRef.current;

      // sem chuva sobram poucas gotas lentas
      const base = Math.max(p, 0.035);
      const escala = w / 600;
      let porSegundo = (5 + Math.pow(base, 1.35) * 520) * escala;
      let velocidade = 320 + base * 1150;
      if (lento) {
        porSegundo *= 0.25;
        velocidade *= 0.5;
      }
      // inclinação cresce com a chuva, com uma rajada de vento lenta
      const angulo = (base * 16 + Math.sin(t * 0.4) * 3 * base) * (Math.PI / 180);
      const tan = Math.tan(angulo);

      acumulado += porSegundo * dt;
      while (acumulado >= 1) {
        acumulado -= 1;
        const g = livresG.pop() ?? ({} as Gota);
        const perto = Math.random() < 0.35;
        const v = velocidade * (perto ? 1.15 : 0.7) * (0.85 + Math.random() * 0.3);
        g.vy = v;
        g.vx = v * tan;
        g.perto = perto;
        g.y = -40 - Math.random() * 60;
        g.x = Math.random() * (w + h * tan) - h * tan;
        gotas.push(g);
      }

      ctx.clearRect(0, 0, w, h);

      // gotas: dois traços, longe (fino, apagado) e perto (forte)
      for (const camada of [false, true]) {
        ctx.beginPath();
        ctx.lineWidth = camada ? 1.6 : 1;
        ctx.strokeStyle = `rgba(${COR}, ${camada ? 0.85 : 0.38})`;
        for (let i = gotas.length - 1; i >= 0; i--) {
          const g = gotas[i];
          if (g.perto !== camada) continue;
          g.x += g.vx * dt;
          g.y += g.vy * dt;
          const comp = 0.032; // rastro de ~32 ms
          ctx.moveTo(g.x, g.y);
          ctx.lineTo(g.x - g.vx * comp, g.y - g.vy * comp);
          if (g.y > h - 2) {
            if (g.perto && !lento && p > 0.08) {
              const n = 2 + ((Math.random() * 2) | 0);
              for (let k = 0; k < n; k++) {
                const r = livresR.pop() ?? ({} as Respingo);
                r.x = g.x;
                r.y = h - 2;
                r.vx = (Math.random() - 0.5) * 160 + g.vx * 0.2;
                r.vy = -(80 + Math.random() * 160);
                r.vida = 0.45;
                respingos.push(r);
              }
            }
            gotas[i] = gotas[gotas.length - 1];
            gotas.pop();
            livresG.push(g);
          }
        }
        ctx.stroke();
      }

      // respingos
      ctx.fillStyle = `rgba(${COR}, 0.7)`;
      ctx.beginPath();
      for (let i = respingos.length - 1; i >= 0; i--) {
        const r = respingos[i];
        r.vida -= dt;
        r.vy += GRAVIDADE * dt;
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        if (r.vida <= 0 || r.y > h) {
          respingos[i] = respingos[respingos.length - 1];
          respingos.pop();
          livresR.push(r);
          continue;
        }
        ctx.rect(r.x, r.y, 2, 2);
      }
      ctx.fill();

      raf = requestAnimationFrame(quadro);
    };
    raf = requestAnimationFrame(quadro);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full"
      style={{
        maskImage: "linear-gradient(to bottom, transparent 0%, #000 32%, #000 100%)",
        WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, #000 32%, #000 100%)",
      }}
      aria-hidden
    />
  );
}

function CardChuvaBase({ chuvaPct }: { chuvaPct: number }) {
  const nome = nomeChuva(chuvaPct);
  const parcela = parcelaChuva(chuvaPct);
  return (
    <section className="card-vidro h-full" aria-label="Chuva">
      <div className="leitura absolute inset-0">
        <ChuvaCanvas chuvaPct={chuvaPct} />
      </div>
      {/* um véu escuro embaixo para o rótulo ficar legível sobre a chuva */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5"
        style={{ background: "linear-gradient(transparent, rgb(11 22 40 / 0.85))" }}
        aria-hidden
      />
      <div className="relative flex h-full flex-col justify-between p-[clamp(18px,2.1vw,40px)]">
        <div className="flex items-start justify-between">
          <h2 className="rotulo">Chuva</h2>
          <p className="valor leitura text-chuva">
            {chuvaPct}
            <span className="ml-1 text-[0.5em] text-texto-2">%</span>
          </p>
        </div>
        <div className="leitura">
          <p className="font-semibold leading-[1.05] text-texto" style={{ fontSize: "clamp(20px, 2.5vw, 48px)", letterSpacing: "-0.01em" }}>
            {nome}
          </p>
          <p className="mt-3 text-[clamp(12px,0.95vw,18px)] text-texto-2">
            {parcela > 0 ? (
              <>
                soma <span className="font-mono tabular text-texto">{parcela}</span> pontos ao risco
              </>
            ) : (
              "não soma nada ao risco"
            )}
          </p>
        </div>
      </div>
    </section>
  );
}

export const CardChuva = memo(CardChuvaBase);
