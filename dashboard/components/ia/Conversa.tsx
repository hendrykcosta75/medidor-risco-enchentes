"use client";

import { useEffect, useRef, useState } from "react";
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { Streamdown } from "streamdown";
import { ResultadoFerramenta } from "./Ferramentas";

// A conversa da aba IA: mensagens, o campo de pergunta e a tela vazia.
// Como um chat comum: a resposta num balão claro à esquerda, a pergunta num
// balão escuro à direita, o campo flutuando embaixo.

export function Mensagem({ m, animando, aoPerguntar }: { m: UIMessage; animando: boolean; aoPerguntar(q: string): void }) {
  if (m.role === "user") {
    const t = m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
    return (
      <div className="flex justify-end">
        <p className="max-w-[80%] whitespace-pre-wrap rounded-[22px] rounded-br-md bg-texto px-4 py-2.5 text-[15px] leading-relaxed text-white">{t}</p>
      </div>
    );
  }
  // os botões de continuação (bloco "acoes") ficam sempre no fim da resposta
  const ehAcoes = (p: UIMessage["parts"][number]) =>
    isToolUIPart(p) && (p as { input?: { bloco?: { tipo?: string } } }).input?.bloco?.tipo === "acoes";
  // um bloco de interface só aparece pronto: enquanto o modelo ainda escreve
  // o JSON dele, nada de "montando…" nem espaço vazio na conversa
  const pronta = (p: UIMessage["parts"][number]) => {
    if (p.type === "text") return p.text.trim() !== "";
    if (!isToolUIPart(p)) return false;
    return getToolName(p) !== "mostrar_bloco" || p.state === "output-available";
  };
  const visiveis = m.parts.filter(pronta);
  const partes = [...visiveis.filter((p) => !ehAcoes(p)), ...visiveis.filter(ehAcoes)];
  if (partes.length === 0 && !animando) return null;
  return (
    <div className="mr-auto w-fit min-w-[min(100%,280px)] max-w-[92%] rounded-[22px] rounded-bl-md bg-white/90 px-5 py-4 text-[15px] leading-[1.7] text-texto-2 shadow-[0_8px_24px_-18px_rgb(16_42_84/0.45)]">
      {partes.map((p, i) => {
        if (p.type === "text")
          return (
            <Streamdown key={i} className="md-ia" isAnimating={animando} controls={false}>
              {p.text}
            </Streamdown>
          );
        if (isToolUIPart(p)) return <ResultadoFerramenta key={i} parte={p} aoPerguntar={aoPerguntar} />;
        return null;
      })}
      {partes.length === 0 && <p className="texto-brilho text-[14px] leading-6">Pensando…</p>}
    </div>
  );
}

/** Rola para o fim quando chega texto novo, a menos que a pessoa tenha subido a conversa. */
export function useRolarParaFim(dep: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const [preso, setPreso] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (el && preso) el.scrollTop = el.scrollHeight;
  }, [dep, preso]);
  const aoRolar = () => {
    const el = ref.current;
    if (el) setPreso(el.scrollHeight - el.scrollTop - el.clientHeight < 48);
  };
  return { ref, aoRolar };
}

interface PropsCampo {
  valor: string;
  aoMudar(v: string): void;
  aoEnviar(): void;
  aoParar(): void;
  ocupado: boolean;
  desligado: boolean;
}

/** Campo de pergunta: cresce com o texto, Enter envia, Shift+Enter quebra a linha. */
export function Campo({ valor, aoMudar, aoEnviar, aoParar, ocupado, desligado }: PropsCampo) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = Math.min(160, el.scrollHeight) + "px";
  }, [valor]);
  useEffect(() => {
    if (!desligado) ref.current?.focus();
  }, [desligado]);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        aoEnviar();
      }}
      className="flex items-end gap-2 rounded-[28px] border border-borda bg-white/90 p-2 pl-5 shadow-[0_12px_40px_-24px_rgb(16_42_84/0.5)] focus-within:border-borda-forte"
    >
      <textarea
        ref={ref}
        rows={1}
        value={valor}
        disabled={desligado}
        onChange={(e) => aoMudar(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            aoEnviar();
          }
        }}
        placeholder={desligado ? "Configure a chave para conversar" : "Pergunte sobre o medidor…"}
        aria-label="Pergunta"
        className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent py-2 text-[15px] leading-6 text-texto placeholder:text-texto-3 focus:outline-none disabled:opacity-60"
      />
      {ocupado ? (
        <button
          type="button"
          onClick={aoParar}
          aria-label="Parar a resposta"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-texto text-white transition-colors hover:bg-texto/85"
        >
          <span className="h-3 w-3 rounded-[3px] bg-white" />
        </button>
      ) : (
        <button
          type="submit"
          disabled={desligado || !valor.trim()}
          aria-label="Enviar"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-texto text-white transition-colors hover:bg-texto/85 disabled:bg-texto/15"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
        </button>
      )}
    </form>
  );
}

const SUGESTOES = [
  { titulo: "Qual o risco agora?", sub: "índice, faixa e o que pesa mais" },
  { titulo: "O Arduino está ok?", sub: "bridge, cabo e linhas DADOS" },
  { titulo: "Simula uma enchente", sub: "toca o cenário no bridge simulado" },
  { titulo: "Como funciona o índice?", sub: "a fórmula e as faixas" },
];

export function TelaVazia({ aoPerguntar, desligado }: { aoPerguntar(q: string): void; desligado: boolean }) {
  return (
    <div className="flex flex-col items-center pt-[10vh] text-center">
      <p className="font-display text-[26px] font-black uppercase tracking-[0.02em] text-texto 2xl:text-[30px]">Pergunte ao medidor</p>
      <p className="mt-2 max-w-[460px] text-[14px] leading-relaxed text-texto-3">
        Lê o painel, confere o Arduino, toca cenários no bridge simulado e explica o projeto com o README e o sketch.
      </p>
      <div className="mt-8 grid w-full max-w-[640px] grid-cols-2 gap-2.5">
        {SUGESTOES.map((s) => (
          <button
            key={s.titulo}
            type="button"
            disabled={desligado}
            onClick={() => aoPerguntar(s.titulo)}
            className="rounded-[18px] border border-borda bg-white/55 px-4 py-3 text-left transition-colors hover:bg-white/90 disabled:opacity-50"
          >
            <span className="block text-[14px] font-medium text-texto">{s.titulo}</span>
            <span className="mt-0.5 block text-[12.5px] text-texto-3">{s.sub}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function ComoConfigurar({ variavel, aoTestar }: { variavel: string; aoTestar(): void }) {
  const cod = "rounded-md bg-texto/[0.06] px-1.5 py-0.5 font-mono text-[12.5px] text-texto";
  return (
    <div className="mx-auto mt-[8vh] max-w-[520px] text-[14px] leading-relaxed text-texto-2">
      <p className="font-display text-[22px] font-black uppercase tracking-[0.02em] text-texto">Falta a chave</p>
      <p className="mt-2">O assistente usa a sua chave do OpenRouter ou da DeepSeek. Ela fica só no servidor do painel e nunca vai para o navegador.</p>
      <ol className="mt-4 space-y-2.5">
        {[
          <>
            Copiem <span className={cod}>dashboard/.env.example</span> para <span className={cod}>.env.local</span>.
          </>,
          <>
            Preencham <span className={cod}>PROVEDOR_IA</span> e a chave em <span className={cod}>{variavel}</span>.
          </>,
          <>O painel lê o arquivo sozinho em alguns segundos; recarreguem esta página.</>,
        ].map((t, i) => (
          <li key={i} className="flex gap-3">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-texto/[0.07] font-mono text-[11px] text-texto">{i + 1}</span>
            <span>{t}</span>
          </li>
        ))}
      </ol>
      <button type="button" onClick={aoTestar} className="mt-6 rounded-full bg-texto px-4 py-2 text-[13px] font-medium text-white hover:bg-texto/85">
        Testar com respostas simuladas
      </button>
    </div>
  );
}
