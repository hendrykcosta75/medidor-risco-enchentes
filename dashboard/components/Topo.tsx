"use client";

import { memo, useEffect, useState } from "react";
import Link from "next/link";
import { TituloAgua } from "./TituloAgua";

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
  aba: "painel" | "saude";
  /** botão de som do alarme; só no painel */
  som?: boolean;
  aoAlternarSom?: () => void;
}

const ABAS = [
  { id: "painel", rotulo: "Painel", href: "/" },
  { id: "saude", rotulo: "Saúde", href: "/saude" },
] as const;

function TopoBase({ nivelPct, ultimaAtualizacao, fonte, aba, som, aoAlternarSom }: Props) {
  return (
    <header className="flex h-12 items-center gap-6 2xl:h-16">
      <h1 className="sr-only">Medidor de enchente</h1>
      <div className="min-w-[45%] flex-[0_1_auto]">
        <TituloAgua modo="nivel" nivelPct={nivelPct} fonte="clamp(20px, 3.33vw, 64px)" />
      </div>
      <nav className="flex flex-1 justify-center" aria-label="Abas">
        <div className="flex gap-1 rounded-lg border border-borda p-1">
          {ABAS.map((a) => (
            <Link
              key={a.id}
              href={a.href}
              aria-current={a.id === aba ? "page" : undefined}
              className={`flex h-8 items-center rounded-md px-3 text-[14px] transition-colors duration-150 2xl:h-9 2xl:px-4 2xl:text-[15px] ${
                a.id === aba ? "bg-white/[0.08] font-medium text-texto" : "text-texto-3 hover:bg-white/[0.04] hover:text-texto-2"
              }`}
            >
              {a.rotulo}
            </Link>
          ))}
        </div>
      </nav>

      <div className="flex shrink-0 items-center gap-4">
        <p className="meta flex items-center gap-2 whitespace-nowrap">
          <span className="tabular">
            <HaQuanto desde={ultimaAtualizacao} />
          </span>
          <span className="hidden items-center gap-2 xl:flex">
            <span aria-hidden>·</span>
            <span>{fonte}</span>
          </span>
        </p>
        {aoAlternarSom && (
          <button
            type="button"
            onClick={aoAlternarSom}
            aria-pressed={som}
            title={som ? "Silenciar o alarme do transbordo" : "Ligar o som no transbordo"}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-borda text-texto-3 transition-colors duration-150 hover:bg-white/[0.04] hover:text-texto focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-texto-3"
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
