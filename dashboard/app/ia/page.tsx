"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { ComoConfigurar, Mensagem, useRolarParaFim } from "@/components/ChatIA";
import { Ceu } from "@/components/Ceu";
import { Topo } from "@/components/Topo";
import { useCenarios } from "@/hooks/useCenarios";
import { FAIXAS, fmt1 } from "@/lib/faixas";

interface StatusIA {
  provedor: string;
  modelo: string;
  variavel: string;
  configurado: boolean;
}

const PERGUNTAS = ["Qual o risco agora?", "O Arduino está ok?", "Simula uma enchente", "Como funciona o índice?", "Como estão as ligações?", "Volta ao rio automático"];

/**
 * Aba IA: um agente que responde sobre o medidor usando ferramentas do
 * projeto (leitura atual, histórico, saúde, cenários e o README). O modelo
 * roda em /api/ia, no servidor, com a chave do .env.local.
 */
export default function IA() {
  const { origem, leitura, ultimaAtualizacao } = useCenarios();
  const [status, setStatus] = useState<StatusIA | null>(null);
  const [falso, setFalso] = useState(false);
  const falsoRef = useRef(false);
  falsoRef.current = falso;
  const [texto, setTexto] = useState("");

  useEffect(() => {
    fetch("/api/ia/status")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/ia",
        prepareSendMessagesRequest: ({ messages }) => ({ body: { messages, falso: falsoRef.current } }),
      }),
    [],
  );
  const { messages, sendMessage, status: estado, stop, error, regenerate, setMessages } = useChat({ transport });
  const ocupado = estado === "submitted" || estado === "streaming";
  const { ref: rolagem, aoRolar } = useRolarParaFim(messages);

  const podeConversar = falso || !!status?.configurado;
  const enviar = (t: string) => {
    const q = t.trim();
    if (!q || ocupado || !podeConversar) return;
    sendMessage({ text: q });
    setTexto("");
  };

  const info = leitura ? FAIXAS[leitura.faixa] : null;

  return (
    <>
      <Ceu faixa={leitura?.faixa ?? null} />
      <main className="flex h-screen flex-col gap-6 p-6 2xl:gap-8 2xl:p-12">
        <Topo nivelPct={leitura?.nivelPct ?? 45} ultimaAtualizacao={ultimaAtualizacao} fonte={origem} aba="ia" />

        <div className="grid min-h-0 flex-1 grid-cols-[1fr_340px] gap-4 2xl:grid-cols-[1fr_400px]">
          {/* conversa */}
          <section className="card flex min-h-0 flex-col overflow-hidden" aria-label="Conversa com o assistente">
            <div ref={rolagem} onScroll={aoRolar} className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6 2xl:p-8" aria-live="polite">
              {status && !podeConversar ? (
                <ComoConfigurar variavel={status.variavel} provedor={status.provedor} aoTestar={() => setFalso(true)} />
              ) : messages.length === 0 ? (
                <div className="mx-auto mt-[8vh] max-w-[560px] text-center">
                  <p className="text-[20px] font-medium text-texto 2xl:text-[24px]">Pergunte sobre o medidor</p>
                  <p className="mt-2 text-[14px] leading-relaxed text-texto-2">
                    O assistente lê o painel, confere a saúde do Arduino, toca cenários no bridge simulado e explica o projeto com o README e o
                    sketch. Ele não grava o Arduino nem abre a porta serial.
                  </p>
                </div>
              ) : (
                messages.map((m) => <Mensagem key={m.id} m={m} />)
              )}
              {estado === "submitted" && <p className="animate-pulse text-[13px] text-texto-3">pensando…</p>}
              {error && (
                <div className="flex items-center gap-3 rounded-2xl bg-[#FEE2E2]/80 px-4 py-3 text-[13px] text-[#991B1B]">
                  <span className="flex-1">{error.message.startsWith("{") ? "Não consegui falar com o assistente." : error.message}</span>
                  <button type="button" onClick={() => regenerate()} className="rounded-full bg-white px-3 py-1 font-medium hover:bg-white/80">
                    Tentar de novo
                  </button>
                </div>
              )}
            </div>

            <form
              className="flex items-center gap-2 border-t border-borda p-3 2xl:p-4"
              onSubmit={(e) => {
                e.preventDefault();
                enviar(texto);
              }}
            >
              <input
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                disabled={!podeConversar}
                placeholder={podeConversar ? "Escreva uma pergunta…" : "Configure a chave para conversar"}
                aria-label="Pergunta"
                className="h-11 min-w-0 flex-1 rounded-full bg-white/70 px-5 text-[14px] text-texto placeholder:text-texto-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-texto disabled:opacity-60"
              />
              {ocupado ? (
                <button type="button" onClick={stop} className="h-11 rounded-full bg-elevado px-5 text-[14px] font-medium text-texto hover:bg-white">
                  Parar
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!podeConversar || !texto.trim()}
                  className="h-11 rounded-full bg-texto px-5 text-[14px] font-medium text-white transition-colors hover:bg-texto/85 disabled:bg-texto/25"
                >
                  Enviar
                </button>
              )}
            </form>
          </section>

          {/* lado: perguntas prontas, o que o painel vê, modelo */}
          <div className="flex min-h-0 flex-col gap-4">
            <section className="card p-5 2xl:p-6" aria-label="Perguntas prontas">
              <h2 className="text-[15px] font-medium text-texto 2xl:text-[17px]">Perguntas prontas</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {PERGUNTAS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => enviar(q)}
                    disabled={ocupado || !podeConversar}
                    className="rounded-full bg-elevado px-3.5 py-1.5 text-[13px] text-texto transition-colors hover:bg-white disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </section>

            <section className="card p-5 2xl:p-6" aria-label="Agora no painel">
              <h2 className="text-[15px] font-medium text-texto 2xl:text-[17px]">Agora no painel</h2>
              {leitura && info ? (
                <>
                  <p className="mt-2 flex items-baseline gap-2">
                    <span className="text-[40px] font-medium leading-none text-texto tabular">{leitura.indice}</span>
                    <span className="text-[16px] text-texto-3">%</span>
                    <span className="ml-1 text-[14px] font-medium" style={{ color: info.corTexto }}>
                      faixa {leitura.faixa} · {info.nome}
                    </span>
                  </p>
                  <p className="mt-1 text-[13px] text-texto-2 tabular">
                    nível {fmt1(leitura.nivelCm)} cm · chuva {leitura.chuvaPct}%
                  </p>
                </>
              ) : (
                <p className="mt-2 text-[13px] text-texto-2">sem leitura agora</p>
              )}
              <p className="mt-2 text-[12px] text-texto-3">{origem}</p>
            </section>

            <section className="card mt-auto p-5 text-[12px] leading-relaxed text-texto-3 2xl:p-6" aria-label="Modelo">
              <p>
                {falso ? (
                  <>
                    <span className="font-medium text-texto-2">Modo de teste</span>: respostas simuladas, sem modelo.
                  </>
                ) : status ? (
                  <>
                    Modelo <span className="font-mono text-texto-2">{status.modelo}</span> pelo{" "}
                    {status.provedor === "deepseek" ? "DeepSeek" : "OpenRouter"}
                    {status.configurado ? "." : " (sem chave)."}
                  </>
                ) : (
                  "Verificando o provedor…"
                )}
              </p>
              <div className="mt-2 flex gap-3">
                {messages.length > 0 && (
                  <button type="button" onClick={() => setMessages([])} className="underline underline-offset-2 hover:text-texto-2">
                    Limpar conversa
                  </button>
                )}
                {status?.configurado && (
                  <button type="button" onClick={() => setFalso((v) => !v)} className="underline underline-offset-2 hover:text-texto-2">
                    {falso ? "Usar o modelo de verdade" : "Usar respostas simuladas"}
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
