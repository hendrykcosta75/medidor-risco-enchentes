"use client";

import "streamdown/styles.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { Campo, ComoConfigurar, Mensagem, TelaVazia, useRolarParaFim } from "@/components/ia/Conversa";
import { Ceu } from "@/components/Ceu";
import { Topo } from "@/components/Topo";
import { useCenarios } from "@/hooks/useCenarios";

interface StatusIA {
  provedor: string;
  modelo: string;
  variavel: string;
  configurado: boolean;
}

/**
 * Aba IA: um assistente que responde sobre o medidor usando ferramentas do
 * projeto. As respostas são markdown (Streamdown) e blocos de interface que o
 * agente escolhe (ferramenta mostrar_bloco) e a aba desenha.
 */
export default function IA() {
  const { origem, leitura, ultimaAtualizacao } = useCenarios();
  const [status, setStatus] = useState<StatusIA | null>(null);
  const [falso, setFalso] = useState(false);
  const falsoRef = useRef(false);
  useEffect(() => {
    falsoRef.current = falso;
  }, [falso]);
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

  const perguntar = (t: string) => {
    const q = t.trim();
    if (!q || ocupado || !podeConversar) return;
    sendMessage({ text: q });
    setTexto("");
  };

  const vazia = messages.length === 0;
  const modelo = falso ? "respostas simuladas" : status ? `${status.modelo} · ${status.provedor === "deepseek" ? "DeepSeek" : "OpenRouter"}` : "";

  return (
    <>
      <Ceu faixa={leitura?.faixa ?? null} />
      <main className="flex h-screen flex-col gap-6 p-6 2xl:gap-8 2xl:p-12">
        <Topo nivelPct={leitura?.nivelPct ?? 45} ultimaAtualizacao={ultimaAtualizacao} fonte={origem} aba="ia" />

        <section className="card relative flex min-h-0 flex-1 flex-col overflow-hidden" aria-label="Conversa com o assistente">
          <div ref={rolagem} onScroll={aoRolar} className="min-h-0 flex-1 overflow-y-auto" aria-live="polite">
            <div className="mx-auto w-full max-w-[760px] px-6 pb-8 pt-8">
              {status && !podeConversar ? (
                <ComoConfigurar variavel={status.variavel} aoTestar={() => setFalso(true)} />
              ) : vazia ? (
                <TelaVazia aoPerguntar={perguntar} desligado={!podeConversar} />
              ) : (
                <div className="space-y-7">
                  {messages.map((m, i) => (
                    <Mensagem key={m.id} m={m} animando={estado === "streaming" && i === messages.length - 1} aoPerguntar={perguntar} />
                  ))}
                  {estado === "submitted" && (
                    <div className="w-fit rounded-[22px] rounded-bl-md bg-white/90 px-5 py-3">
                      <p className="texto-brilho text-[14px]">Pensando…</p>
                    </div>
                  )}
                </div>
              )}
              {error && (
                <div className="mt-6 flex items-center gap-3 rounded-[18px] bg-[#FEF2F2]/85 px-4 py-3 text-[13.5px] text-[#991B1B]">
                  <span className="flex-1">{error.message.startsWith("{") ? "Não consegui falar com o assistente." : error.message}</span>
                  <button type="button" onClick={() => regenerate()} className="rounded-full bg-white px-3 py-1 font-medium hover:bg-white/80">
                    Tentar de novo
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="mx-auto w-full max-w-[760px] px-6 pb-5">
            <Campo valor={texto} aoMudar={setTexto} aoEnviar={() => perguntar(texto)} aoParar={stop} ocupado={ocupado} desligado={!podeConversar} />
            <div className="mt-2 flex items-center justify-center gap-3 text-[11.5px] text-texto-3">
              {modelo && <span className="font-mono">{modelo}</span>}
              <span aria-hidden>·</span>
              <span>pode errar; os números vêm das ferramentas</span>
              {!vazia && (
                <>
                  <span aria-hidden>·</span>
                  <button type="button" onClick={() => setMessages([])} className="underline-offset-2 hover:text-texto-2 hover:underline">
                    nova conversa
                  </button>
                </>
              )}
              {status?.configurado && (
                <>
                  <span aria-hidden>·</span>
                  <button type="button" onClick={() => setFalso((v) => !v)} className="underline-offset-2 hover:text-texto-2 hover:underline">
                    {falso ? "usar o modelo" : "modo de teste"}
                  </button>
                </>
              )}
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
