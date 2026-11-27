"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { getToolName, isToolUIPart, type UIMessage } from "ai";

// Peças da aba IA: o texto das respostas (markdown simples), as chamadas de
// ferramenta mostradas de forma discreta e o cartão de configuração.

// ---------- markdown mínimo: parágrafos, listas, **negrito**, *itálico*, `código` ----------

function inline(t: string, chave: string) {
  const partes = t.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g);
  return partes.map((p, i) => {
    const k = `${chave}-${i}`;
    if (p.startsWith("**") && p.endsWith("**") && p.length > 4) return <strong key={k} className="font-semibold text-texto">{p.slice(2, -2)}</strong>;
    if (p.startsWith("`") && p.endsWith("`") && p.length > 2) return <code key={k} className="rounded bg-texto/[0.06] px-1 font-mono text-[0.92em]">{p.slice(1, -1)}</code>;
    if (p.startsWith("*") && p.endsWith("*") && p.length > 2) return <em key={k}>{p.slice(1, -1)}</em>;
    return <Fragment key={k}>{p}</Fragment>;
  });
}

export function Markdown({ texto }: { texto: string }) {
  const blocos = texto.trim().split(/\n{2,}/);
  return (
    <div className="space-y-2.5">
      {blocos.map((b, i) => {
        const linhas = b.split("\n");
        if (linhas.every((l) => /^\s*([-*]|\d+\.)\s+/.test(l))) {
          const numerada = /^\s*\d+\./.test(linhas[0]);
          const Lista = numerada ? "ol" : "ul";
          return (
            <Lista key={i} className={`space-y-1 pl-5 ${numerada ? "list-decimal" : "list-disc"} marker:text-texto-3`}>
              {linhas.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\s*([-*]|\d+\.)\s+/, ""), `${i}-${j}`)}</li>
              ))}
            </Lista>
          );
        }
        if (linhas.length >= 2 && linhas.every((l) => l.trim().startsWith("|"))) {
          const celulas = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
          const corpo = linhas.filter((l) => !/^\s*\|?\s*:?-{2,}/.test(l));
          const [cab, ...resto] = corpo.map(celulas);
          return (
            <div key={i} className="overflow-x-auto">
              <table className="w-full border-collapse text-[13px]">
                <thead>
                  <tr>{cab.map((c, j) => <th key={j} className="border-b border-borda-forte px-2 py-1 text-left font-medium text-texto">{inline(c, `${i}-h${j}`)}</th>)}</tr>
                </thead>
                <tbody>
                  {resto.map((r, k) => (
                    <tr key={k}>{r.map((c, j) => <td key={j} className="border-b border-borda px-2 py-1">{inline(c, `${i}-${k}-${j}`)}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (/^#{1,4} /.test(b)) return <p key={i} className="font-semibold text-texto">{inline(b.replace(/^#+ /, ""), `${i}`)}</p>;
        return (
          <p key={i}>
            {linhas.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {inline(l, `${i}-${j}`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

// ---------- chamadas de ferramenta ----------

const NOMES: Record<string, [string, string]> = {
  ler_leitura_atual: ["lendo a leitura atual", "leu a leitura atual"],
  historico_recente: ["lendo o histórico", "leu o histórico recente"],
  verificar_saude: ["verificando o Arduino e o bridge", "verificou o Arduino e o bridge"],
  listar_cenarios: ["listando os cenários", "listou os cenários"],
  tocar_cenario: ["pedindo o cenário ao bridge", "pediu o cenário ao bridge"],
  explicar_projeto: ["consultando o README", "consultou o README"],
};

type ParteFerramenta = Extract<UIMessage["parts"][number], { toolCallId: string }>;

export function ChamadaFerramenta({ parte }: { parte: ParteFerramenta }) {
  const nome = getToolName(parte);
  const [rodando, feito] = NOMES[nome] ?? [nome, nome];
  const p = parte as ParteFerramenta & { state: string; input?: Record<string, unknown>; output?: unknown; errorText?: string };
  const pronto = p.state === "output-available";
  const erro = p.state === "output-error";
  const detalhe = p.input && Object.keys(p.input).length ? Object.values(p.input).join(", ") : "";
  return (
    <details className="group my-1 text-[12px] text-texto-3">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-full px-2 py-0.5 hover:bg-texto/[0.05]">
        <span
          aria-hidden
          className={`h-1.5 w-1.5 rounded-full ${erro ? "bg-[#DC2626]" : pronto ? "bg-[#10B981]" : "animate-pulse bg-texto-3"}`}
        />
        <span>
          {erro ? `falhou: ${feito}` : pronto ? feito : `${rodando}…`}
          {detalhe && <span className="font-mono"> · {detalhe}</span>}
        </span>
        <span aria-hidden className="transition-transform group-open:rotate-90">›</span>
      </summary>
      <pre className="mt-1 max-h-48 overflow-auto rounded-xl bg-texto/[0.04] p-2.5 font-mono text-[11px] leading-relaxed text-texto-2">
        {erro ? p.errorText : JSON.stringify(p.output ?? p.input ?? {}, null, 2)}
      </pre>
    </details>
  );
}

export function Mensagem({ m }: { m: UIMessage }) {
  if (m.role === "user") {
    const t = m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
    return (
      <div className="flex justify-end">
        <p className="max-w-[78%] whitespace-pre-wrap rounded-[20px] rounded-br-md bg-texto px-4 py-2.5 text-[14px] text-white 2xl:text-[15px]">{t}</p>
      </div>
    );
  }
  return (
    <div className="max-w-[88%] text-[14px] leading-relaxed text-texto-2 2xl:text-[15px]">
      {m.parts.map((p, i) => {
        if (p.type === "text") return <Markdown key={i} texto={p.text} />;
        if (isToolUIPart(p)) return <ChamadaFerramenta key={i} parte={p} />;
        return null;
      })}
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
    if (el) setPreso(el.scrollHeight - el.scrollTop - el.clientHeight < 40);
  };
  return { ref, aoRolar };
}

export function ComoConfigurar({ variavel, provedor, aoTestar }: { variavel: string; provedor: string; aoTestar(): void }) {
  return (
    <div className="mx-auto max-w-[620px] rounded-3xl bg-white/70 p-6 text-[14px] leading-relaxed text-texto-2">
      <p className="text-[16px] font-medium text-texto">Falta a chave do provedor de IA</p>
      <p className="mt-2">
        O agente usa a sua chave do OpenRouter ou da DeepSeek. Ela fica só no servidor do painel e nunca vai para o navegador.
      </p>
      <ol className="mt-3 list-decimal space-y-1.5 pl-5">
        <li>
          Copiem <code className="rounded bg-texto/[0.06] px-1 font-mono text-[13px]">dashboard/.env.example</code> para{" "}
          <code className="rounded bg-texto/[0.06] px-1 font-mono text-[13px]">dashboard/.env.local</code>.
        </li>
        <li>
          Preencham <code className="rounded bg-texto/[0.06] px-1 font-mono text-[13px]">PROVEDOR_IA</code> (openrouter ou deepseek) e a
          chave em <code className="rounded bg-texto/[0.06] px-1 font-mono text-[13px]">{variavel}</code>
          {provedor === "openrouter" ? " (ou DEEPSEEK_API_KEY, com PROVEDOR_IA=deepseek)" : ""}.
        </li>
        <li>
          Reiniciem o <code className="rounded bg-texto/[0.06] px-1 font-mono text-[13px]">npm run dev:all</code> para o painel ler o arquivo.
        </li>
      </ol>
      <button
        type="button"
        onClick={aoTestar}
        className="mt-5 h-9 rounded-full bg-texto px-4 text-[13px] font-medium text-white transition-colors hover:bg-texto/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-texto focus-visible:ring-offset-2"
      >
        Testar com respostas simuladas
      </button>
      <p className="mt-2 text-[12px] text-texto-3">O modo de teste escolhe a ferramenta pelas palavras da pergunta e resume o resultado, sem modelo de verdade.</p>
    </div>
  );
}
