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
import { FAIXAS } from "@/lib/faixas";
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
  const cor = FAIXAS[l.faixa].cor;

  return (
    <>
      <main
        className="flex h-screen flex-col gap-[clamp(12px,1.25vw,24px)] p-[clamp(16px,2.5vw,48px)] pt-[clamp(14px,2.1vw,40px)]"
        style={{ ["--faixa" as string]: cor }}
        data-sem-dados={semDados}
        data-borda-alerta={faixaVisivel !== null && faixaVisivel >= 5}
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

        <div className="relative grid min-h-0 flex-1 grid-cols-[1fr_1.3fr_1fr] gap-[clamp(10px,1.25vw,24px)]">
          <CardRio nivelCm={l.nivelCm} nivelPct={l.nivelPct} volumeL={l.volumeL} />
          <CardRisco indice={l.indice} faixa={l.faixa} nivelPct={l.nivelPct} chuvaPct={l.chuvaPct} />
          <CardChuva chuvaPct={l.chuvaPct} />

          <div
            className={`pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 transition-all duration-[600ms] ease-agua ${
              semDados ? "scale-100 opacity-100" : "scale-95 opacity-0"
            }`}
            role="status"
          >
            <div className="rounded-3xl border border-vidro-borda px-10 py-7 text-center shadow-[0_40px_80px_-24px_rgba(0,0,0,0.8)] backdrop-blur-xl" style={{ background: "rgb(11 22 40 / 0.9)" }}>
              <p className="text-[clamp(22px,1.5vw,30px)] font-semibold text-texto">
                {status === "desconectado" ? "Arduino desconectado" : "Sem dados do Arduino"}
              </p>
              <p className="mt-2 text-[clamp(15px,0.95vw,18px)] text-texto-2">
                {status === "desconectado"
                  ? "Confiram o cabo USB; o painel volta sozinho quando ele reconectar."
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
