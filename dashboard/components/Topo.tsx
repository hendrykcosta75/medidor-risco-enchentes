"use client";

import { memo, useEffect, useState } from "react";
import Link from "next/link";
import { BotaoEmail } from "./BotaoEmail";
import { TituloAgua } from "./TituloAgua";
import { useModoSimulado } from "@/hooks/useModoSimulado";

function HaQuanto({ desde }: { desde: number | null }) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (desde === null) return <>aguardando leitura</>;
  const s = Math.max(0, Math.round((agora - desde) / 1000));
  return <>atualizado há {s} s</>;
}

interface Props {
  nivelPct: number;
  ultimaAtualizacao: number | null;
  fonte: string;
  aba: "painel" | "saude" | "esquema" | "simulacao" | "ia";
  /** botão de som do alarme; só no painel */
  som?: boolean;
  aoAlternarSom?: () => void;
}

const ABAS = [
  { id: "painel", rotulo: "Painel", href: "/" },
  { id: "saude", rotulo: "Saúde", href: "/saude" },
  { id: "esquema", rotulo: "Esquema", href: "/esquema" },
  { id: "simulacao", rotulo: "Simulação", href: "/simulacao" },
  { id: "ia", rotulo: "IA", href: "/ia" },
] as const;

function TopoBase({ nivelPct, ultimaAtualizacao, fonte, aba, som, aoAlternarSom }: Props) {
  // trocar de aba mantém o modo simulado
  const sufixo = useModoSimulado() ? "?simulada" : "";
  return (
    <header className="flex h-12 items-center gap-6 2xl:h-16">
      <h1 className="sr-only">Medidor de enchente</h1>
      <div className="min-w-[45%] flex-[0_1_auto]">
        <TituloAgua modo="nivel" nivelPct={nivelPct} fonte="clamp(20px, 3.33vw, 64px)" />
      </div>
      <nav className="flex flex-1 justify-center" aria-label="Abas">
        <div className="flex gap-1 rounded-full bg-white/20 p-1">
          {ABAS.map((a) => (
            <Link
              key={a.id}
              href={a.href + sufixo}
              aria-current={a.id === aba ? "page" : undefined}
              className={`flex h-8 items-center rounded-full px-4 text-[14px] font-medium transition-colors duration-150 2xl:h-10 2xl:px-5 2xl:text-[16px] ${
                a.id === aba ? "bg-white text-texto shadow-[0_4px_12px_-6px_rgb(16_42_84/0.4)]" : "text-white/85 hover:bg-white/15 hover:text-white"
              }`}
            >
              {a.rotulo}
            </Link>
          ))}
        </div>
      </nav>

      <div className="flex shrink-0 items-center gap-4">
        {/* de onde vêm os dados fica na dica; no lugar do selo, o botão dos alertas por email */}
        <p className="whitespace-nowrap text-[13px] text-white/85 2xl:text-[15px]" title={fonte}>
          <span className="tabular">
            <HaQuanto desde={ultimaAtualizacao} />
          </span>
        </p>
        <BotaoEmail />
        {aoAlternarSom && (
          <button
            type="button"
            onClick={aoAlternarSom}
            aria-pressed={som}
            title={som ? "Silenciar o alarme do transbordo" : "Ligar o som no transbordo"}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-white transition-colors duration-150 hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white 2xl:h-10 2xl:w-10"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M11 5 6 9H2v6h4l5 4V5z" />
              {som ? (
                <>
                  <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                  <path d="M19 5a10 10 0 0 1 0 14" />
                </>
              ) : (
                <path d="m22 9-6 6M16 9l6 6" />
              )}
            </svg>
            <span className="sr-only">{som ? "Som ligado" : "Som desligado"}</span>
          </button>
        )}
      </div>
    </header>
  );
}

export const Topo = memo(TopoBase);
