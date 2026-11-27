"use client";

import { useCallback, useEffect, useState } from "react";
import { Aviso, Vinheta } from "@/components/Alertas";
import { Carregamento } from "@/components/Carregamento";
import { CardChuva } from "@/components/CardChuva";
import { CardRio } from "@/components/CardRio";
import { CardRisco } from "@/components/CardRisco";
import { ControleDemo } from "@/components/ControleDemo";
import { Topo } from "@/components/Topo";
import { useSensorStream } from "@/hooks/useSensorStream";
import { FonteSimulada } from "@/lib/fontes/simulada";
import type { Leitura } from "@/lib/protocolo";

const VAZIA: Leitura = { nivelCm: 0, nivelPct: 0, volumeL: 0, chuvaPct: 0, indice: 0, faixa: 1 };

export default function Painel() {
  // Fase 1: só a fonte simulada. Na fase 2 entra a do WebSocket do bridge.
  const [fonte] = useState(() => new FonteSimulada());
  const { leitura, status, ultimaAtualizacao } = useSensorStream(fonte);
  const [som, setSom] = useState(false);
  const alternarSom = useCallback(() => setSom((s) => !s), []);
  // ?carregando deixa a tela de abertura parada (para ensaiar e conferir)
  const [prenderAbertura, setPrenderAbertura] = useState(false);
  useEffect(() => setPrenderAbertura(new URLSearchParams(location.search).has("carregando")), []);

  const l = leitura ?? VAZIA;
  const semDados = status === "sem dados" || status === "desconectado";
  const faixaVisivel = semDados ? null : leitura?.faixa ?? null;

  return (
    <>
      <main
        className="flex h-screen flex-col gap-6 p-6 2xl:gap-8 2xl:p-12"
        data-sem-dados={semDados}
      >
        <Topo
          nivelPct={l.nivelPct}
          status={status}
          ultimaAtualizacao={ultimaAtualizacao}
          fonte="fonte simulada"
          som={som}
          aoAlternarSom={alternarSom}
          aviso={<Aviso faixa={faixaVisivel} indice={l.indice} />}
        />

        <div className="relative grid min-h-0 flex-1 grid-cols-[1fr_1.3fr_1fr] gap-4">
          <CardRio nivelCm={l.nivelCm} nivelPct={l.nivelPct} volumeL={l.volumeL} />
          <CardRisco indice={l.indice} faixa={l.faixa} nivelPct={l.nivelPct} chuvaPct={l.chuvaPct} />
          <CardChuva chuvaPct={l.chuvaPct} />

          <div
            className={`pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 transition-opacity duration-150 ${semDados ? "opacity-100" : "opacity-0"}`}
            role="status"
          >
            <div className="w-[440px] rounded-xl border border-borda-forte bg-elevado p-6 shadow-[0_16px_32px_-16px_rgba(0,0,0,0.8)] 2xl:w-[520px]">
              <p className="flex items-center gap-2 text-[17px] font-medium text-texto 2xl:text-[20px]">
                <span className={`h-1.5 w-1.5 rounded-full ${status === "desconectado" ? "bg-[#EF4444]" : "bg-[#F59E0B]"}`} aria-hidden />
                {status === "desconectado" ? "Arduino desconectado" : "Sem dados do Arduino"}
              </p>
              <p className="mt-2 text-[14px] leading-relaxed text-texto-2 2xl:text-[16px]">
                {status === "desconectado"
                  ? "Confiram o cabo USB. O painel volta sozinho quando ele reconectar."
                  : "Nenhuma leitura há mais de 5 s. Os valores abaixo são os últimos recebidos."}
              </p>
            </div>
          </div>
        </div>
      </main>

      <Vinheta faixa={faixaVisivel} som={som} />
      <ControleDemo fonte={fonte} />
      <Carregamento pronto={leitura !== null && !prenderAbertura} mensagem="aguardando a primeira leitura do Arduino · fonte simulada" />
    </>
  );
}
