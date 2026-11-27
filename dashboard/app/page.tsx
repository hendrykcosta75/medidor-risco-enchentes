"use client";

import { useCallback, useEffect, useState } from "react";
import { Vinheta } from "@/components/Alertas";
import { Carregamento } from "@/components/Carregamento";
import { Ceu } from "@/components/Ceu";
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
      <Ceu faixa={leitura?.faixa ?? null} />
      <main
        className="flex h-screen flex-col gap-6 p-6 2xl:gap-8 2xl:p-12"
        data-sem-dados={semDados}
      >
        <Topo
          nivelPct={l.nivelPct}
          ultimaAtualizacao={ultimaAtualizacao}
          fonte="fonte simulada"
          aba="painel"
          som={som}
          aoAlternarSom={alternarSom}
        />

        <div className="relative grid min-h-0 flex-1 grid-cols-[1fr_1.3fr_1fr] gap-4">
          <CardRio nivelCm={l.nivelCm} nivelPct={l.nivelPct} volumeL={l.volumeL} />
          <CardRisco indice={l.indice} faixa={l.faixa} nivelPct={l.nivelPct} chuvaPct={l.chuvaPct} />
          <CardChuva chuvaPct={l.chuvaPct} />

          <div
            className={`pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 transition-opacity duration-150 ${semDados ? "opacity-100" : "opacity-0"}`}
            role="status"
          >
            <div className="w-[440px] rounded-3xl bg-white p-8 shadow-[0_24px_60px_-24px_rgb(16_42_84/0.55)] 2xl:w-[520px]">
              <p className="text-[17px] font-medium text-texto 2xl:text-[20px]">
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
