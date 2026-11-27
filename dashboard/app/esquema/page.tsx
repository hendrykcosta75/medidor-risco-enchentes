"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Ceu } from "@/components/Ceu";
import { Topo } from "@/components/Topo";
import { useModoSimulado } from "@/hooks/useModoSimulado";
import { useSensorStream } from "@/hooks/useSensorStream";
import { PECAS } from "@/lib/circuito";
import { FonteSimulada } from "@/lib/fontes/simulada";
import { FonteWebSocket } from "@/lib/fontes/websocket";

type MsgFigura = { fonte: "esquema"; tipo: "hover" | "selecionar" | "pronto"; id?: string | null };

/**
 * Aba Esquema: o circuito montado, em 3D (public/esquema/circuito.html, feito
 * com o Colorfigures), e a tabela das ligações. Passar o mouse numa linha
 * destaca a peça na figura e vice-versa; os LEDs da figura seguem a faixa que
 * está chegando do Arduino (ou da simulação).
 */
export default function Esquema() {
  const simulada = useModoSimulado();
  const fonte = useMemo(() => (simulada === null ? null : simulada ? new FonteSimulada() : new FonteWebSocket()), [simulada]);
  const { leitura, status, ultimaAtualizacao, origem } = useSensorStream(fonte);
  const figura = useRef<HTMLIFrameElement>(null);
  const [destaque, setDestaque] = useState<string | null>(null);
  const [selecao, setSelecao] = useState<string | null>(null);
  const [pronta, setPronta] = useState(false);

  const mandar = useCallback((msg: object) => {
    figura.current?.contentWindow?.postMessage(msg, location.origin);
  }, []);

  useEffect(() => {
    const ouvir = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== figura.current?.contentWindow) return;
      const m = e.data as MsgFigura;
      if (m?.fonte !== "esquema") return;
      if (m.tipo === "pronto") setPronta(true);
      else if (m.tipo === "hover") setDestaque(m.id ?? null);
      else if (m.tipo === "selecionar") setSelecao(m.id ?? null);
    };
    addEventListener("message", ouvir);
    // a figura pode ter carregado antes desta página hidratar: pergunta se está pronta
    figura.current?.contentWindow?.postMessage({ tipo: "ola" }, location.origin);
    return () => removeEventListener("message", ouvir);
  }, []);

  // a faixa ao vivo acende o LED certo na figura; cada leitura pisca o TX do Uno
  const vivo = status === "ao vivo";
  useEffect(() => {
    if (!pronta) return;
    mandar({ tipo: "faixa", faixa: vivo ? (leitura?.faixa ?? null) : null, vivo, linha: vivo });
  }, [pronta, leitura, vivo, mandar]);

  const passar = (id: string | null) => {
    setDestaque(id);
    mandar({ tipo: "destacar", id });
  };
  const escolher = (id: string) => {
    const novo = selecao === id ? null : id;
    setSelecao(novo);
    mandar({ tipo: "selecionar", id: novo });
  };

  return (
    <>
      <Ceu faixa={null} />
      <main className="flex h-screen flex-col gap-6 p-6 2xl:gap-8 2xl:p-12">
        <Topo nivelPct={leitura?.nivelPct ?? 45} ultimaAtualizacao={ultimaAtualizacao} fonte={simulada ? "fonte simulada" : origem} aba="esquema" />

        <p className="-mt-2 text-[13px] text-white/85 2xl:-mt-4 2xl:text-[15px]">
          O circuito como está montado na protoboard. Arrastem para girar, passem o mouse numa peça para ver o que ela faz
          e cliquem para aproximar. Os LEDs seguem a faixa que está chegando
          {vivo && leitura ? <span className="font-medium text-white"> (agora: faixa {leitura.faixa})</span> : " (sem leitura agora)"}.
        </p>

        <div className="grid min-h-0 flex-1 grid-cols-[1fr_400px] gap-4 2xl:grid-cols-[1fr_460px]">
          <section className="card overflow-hidden p-2" aria-label="Circuito em 3D">
            <iframe
              ref={figura}
              src="/esquema/circuito.html"
              onLoad={() => setPronta(true)}
              title="Circuito do medidor de enchente em 3D"
              className="h-full w-full rounded-[18px] bg-[#f2efe7]"
            />
          </section>

          <section className="card flex min-h-0 flex-col p-5 2xl:p-6" aria-label="Ligações">
            <h2 className="text-[16px] font-medium text-texto 2xl:text-[18px]">Ligações</h2>
            <p className="mt-1 text-[12px] text-texto-3">Componente → pino do Arduino Uno</p>
            <ul className="-mx-2 mt-3 min-h-0 flex-1 overflow-y-auto" onMouseLeave={() => passar(null)}>
              {PECAS.map((p) => {
                const ativo = destaque === p.id || selecao === p.id;
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onMouseEnter={() => passar(p.id)}
                      onFocus={() => passar(p.id)}
                      onClick={() => escolher(p.id)}
                      aria-pressed={selecao === p.id}
                      className={`flex w-full items-start gap-3 rounded-xl px-2 py-1.5 text-left transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-texto ${
                        ativo ? "bg-white/80" : "hover:bg-white/50"
                      }`}
                    >
                      <span className="mt-[5px] h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-texto/30" style={{ background: p.cor }} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-medium text-texto 2xl:text-[14px]">{p.nome}</span>
                        <span className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11.5px] text-texto-2 2xl:text-[12.5px]">
                          {p.ligacoes.map(([a, b]) => (
                            <span key={a} className="whitespace-nowrap">
                              {a} <span className="text-texto-3">→</span> {b}
                            </span>
                          ))}
                          {p.obs && <span className="whitespace-nowrap text-texto-3">{p.obs}</span>}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 border-t border-borda pt-3 text-[12px] leading-relaxed text-texto-3">
              Resistores de 330 Ω no anodo de cada LED. Alimentação pela USB do notebook ou por fonte 9 V / 1 A no P4.
              Figura feita com o{" "}
              <a href="https://april-zhu.com/colorfigures" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-texto-2">
                Colorfigures
              </a>{" "}
              (MIT).
            </p>
          </section>
        </div>
      </main>
    </>
  );
}
