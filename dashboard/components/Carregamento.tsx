"use client";

import { useEffect, useState } from "react";
import { TituloAgua } from "./TituloAgua";

const ONDA =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='28' viewBox='0 0 240 28'><path d='M0 14 C60 0 60 0 120 14 S180 28 240 14 V28 H0Z' fill='%2338BDF8'/></svg>\")";

const MINIMO_MS = 1800;

/**
 * Título enchendo de água em loop até a primeira leitura válida. Aí a água
 * sobe pela tela inteira e o painel aparece por baixo.
 */
export function Carregamento({ pronto, mensagem }: { pronto: boolean; mensagem: string }) {
  const [inicio] = useState(() => Date.now());
  const [fase, setFase] = useState<"loop" | "enchendo" | "saindo" | "fim">("loop");

  useEffect(() => {
    if (!pronto) return;
    const espera = Math.max(0, inicio + MINIMO_MS - Date.now());
    const timers = [
      setTimeout(() => setFase("enchendo"), espera),
      setTimeout(() => setFase("saindo"), espera + 1100),
      setTimeout(() => setFase("fim"), espera + 1700),
    ];
    return () => timers.forEach(clearTimeout);
  }, [pronto, inicio]);

  if (fase === "fim") return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden transition-opacity duration-[600ms] ease-agua ${
        fase === "saindo" ? "opacity-0" : "opacity-100"
      }`}
      style={{ background: "radial-gradient(1200px 600px at 50% 110%, #0B2A4A 0%, #050A14 60%) #050A14" }}
      aria-busy={fase === "loop"}
    >
      <TituloAgua modo={fase === "loop" ? "loop" : "cheio"} fonte="clamp(56px, 5vw, 96px)" />
      <p
        className={`meta mt-10 text-center transition-opacity duration-300 ${fase === "loop" ? "opacity-100" : "opacity-0"}`}
        role="status"
      >
        {mensagem}
      </p>

      {/* a água que sobe e revela o painel */}
      <div
        className="absolute inset-x-0 bottom-0 h-full transition-transform duration-[1000ms] ease-agua"
        style={{ transform: fase === "loop" ? "translateY(calc(100% + 48px))" : "translateY(0%)" }}
        aria-hidden
      >
        <div className="onda onda-1" style={{ backgroundImage: ONDA }} />
        <div className="absolute inset-0" style={{ background: "linear-gradient(#38BDF8 0%, #0EA5E9 10%, #075985 60%, #050A14 100%)" }} />
      </div>
    </div>
  );
}
