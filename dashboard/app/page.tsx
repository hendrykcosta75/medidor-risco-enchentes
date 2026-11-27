"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Vinheta } from "@/components/Alertas";
import { Carregamento } from "@/components/Carregamento";
import { Ceu } from "@/components/Ceu";
import { CardChuva } from "@/components/CardChuva";
import { CardRio } from "@/components/CardRio";
import { CardRisco } from "@/components/CardRisco";
import { ControleDemo } from "@/components/ControleDemo";
import { Topo } from "@/components/Topo";
import { useModoSimulado } from "@/hooks/useModoSimulado";
import { useSensorStream } from "@/hooks/useSensorStream";
import { FonteSimulada } from "@/lib/fontes/simulada";
import { FonteWebSocket } from "@/lib/fontes/websocket";
import type { Leitura } from "@/lib/protocolo";

const VAZIA: Leitura = { nivelCm: 0, nivelPct: 0, volumeL: 0, chuvaPct: 0, indice: 0, faixa: 1 };

function mensagemAbertura(simulada: boolean | null, status: string, origem: string, outroSketch: boolean) {
  if (simulada) return "aguardando a primeira leitura · fonte simulada";
  if (outroSketch) return "o Uno está mandando outra coisa: gravem o sketch medidor_enchentes";
  if (origem === "bridge desligado") return "bridge desligado: rodem npm run dev:all na pasta dashboard";
  if (origem === "bridge sem Arduino") return "bridge ligado, procurando o Arduino: confiram o cabo USB";
  if (status === "desconectado") return `${origem}: confiram o cabo USB`;
  // o medidor_enchentes só manda DADOS depois da primeira medição válida do HC-SR04
  if (origem.startsWith("Arduino em")) return `${origem} · esperando o primeiro eco do HC-SR04 (ponham um obstáculo a 10–30 cm do sensor)`;
  return `aguardando a primeira leitura do Arduino${origem ? ` · ${origem}` : ""}`;
}

export default function Painel() {
  // Arduino pelo bridge/ (ws://localhost:8787); ?simulada usa a fonte do navegador
  const simulada = useModoSimulado();
  const fonte = useMemo(() => (simulada === null ? null : simulada ? new FonteSimulada() : new FonteWebSocket()), [simulada]);
  const { leitura, status, ultimaAtualizacao, origem, outroSketch } = useSensorStream(fonte);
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
          fonte={simulada ? "fonte simulada" : origem}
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
                {outroSketch ? "O Uno está com outro sketch" : status === "desconectado" ? "Arduino desconectado" : "Sem dados do Arduino"}
              </p>
              <p className="mt-2 text-[14px] leading-relaxed text-texto-2 2xl:text-[16px]">
                {outroSketch
                  ? "Chegam linhas pela serial, mas nenhuma é DADOS. Gravem o medidor_enchentes (o teste_hardware é para a aba Saúde)."
                  : status === "desconectado"
                    ? `Confiram o cabo USB e se o bridge está rodando (${origem || "npm run dev:all"}). O painel volta sozinho.`
                    : "Nenhuma leitura há mais de 5 s. Se o Uno acabou de reiniciar, ele só volta a mandar depois que o HC-SR04 medir algo. Os valores abaixo são os últimos recebidos."}
              </p>
            </div>
          </div>
        </div>
      </main>

      <Vinheta faixa={faixaVisivel} som={som} />
      {fonte instanceof FonteSimulada && <ControleDemo fonte={fonte} />}
      <Carregamento pronto={leitura !== null && !prenderAbertura} mensagem={mensagemAbertura(simulada, status, origem, outroSketch)} />
    </>
  );
}
