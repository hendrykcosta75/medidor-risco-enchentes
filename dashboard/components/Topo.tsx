"use client";

import { memo, useEffect, useState, type ReactNode } from "react";
import { TituloAgua } from "./TituloAgua";
import type { StatusSensor } from "@/hooks/useSensorStream";

const ROTULO_STATUS: Record<StatusSensor, string> = {
  conectando: "conectando",
  "ao vivo": "ao vivo",
  "sem dados": "sem dados",
  desconectado: "desconectado",
};

function HaQuanto({ desde }: { desde: number | null }) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (desde === null) return <span>aguardando leitura</span>;
  const s = Math.max(0, Math.round((agora - desde) / 1000));
  return <span className="tabular">atualizado há {s} s</span>;
}

interface Props {
  nivelPct: number;
  status: StatusSensor;
  ultimaAtualizacao: number | null;
  fonte: string;
  som: boolean;
  aoAlternarSom: () => void;
  aviso?: ReactNode;
}

function TopoBase({ nivelPct, status, ultimaAtualizacao, fonte, som, aoAlternarSom, aviso }: Props) {
  const vivo = status === "ao vivo";
  return (
    <header className="flex items-center justify-between gap-8">
      <h1 className="sr-only">Medidor de enchente</h1>
      <div className="min-w-0 flex-[0_1_auto]">
        <TituloAgua modo="nivel" nivelPct={nivelPct} fonte="clamp(20px, 3.33vw, 64px)" />
      </div>
      <div className="flex flex-1 justify-center">{aviso}</div>

      <div className="flex shrink-0 items-center gap-[clamp(10px,1.25vw,24px)]">
        <div className="text-right">
          <p className="flex items-center justify-end gap-2.5 whitespace-nowrap text-[clamp(13px,0.85vw,16px)] font-semibold text-texto">
            <span className="relative flex h-2.5 w-2.5" aria-hidden>
              {vivo && <span className="absolute inset-0 animate-ping rounded-full bg-agua opacity-60 motion-reduce:hidden" />}
              <span
                className={`relative h-2.5 w-2.5 rounded-full ${
                  vivo ? "bg-agua" : status === "conectando" ? "border-2 border-crista" : "border-2 border-texto-3"
                }`}
              />
            </span>
            {ROTULO_STATUS[status]}
          </p>
          <p className="meta mt-1 whitespace-nowrap">
            <HaQuanto desde={ultimaAtualizacao} /> · {fonte}
          </p>
        </div>
        <button
          type="button"
          onClick={aoAlternarSom}
          aria-pressed={som}
          title={som ? "Silenciar o alarme do transbordo" : "Ligar o som no transbordo"}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-vidro-borda bg-vidro text-texto-2 transition-colors hover:text-texto focus-visible:outline-2 focus-visible:outline-crista"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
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
      </div>
    </header>
  );
}

export const Topo = memo(TopoBase);
