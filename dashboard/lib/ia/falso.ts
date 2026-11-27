import "server-only";
import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";

// Modelo falso para testar a aba IA sem chave: escolhe a ferramenta pelas
// palavras da pergunta, chama de verdade e depois resume o que ela devolveu.
// Não entende nada; serve só para ver o fluxo (streaming, ferramentas, erros).

type Parte = { type: string; [k: string]: unknown };
type Mensagem = { role: string; content: string | Parte[] };

const uso = {
  inputTokens: { total: 0, noCache: 0, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 0, text: 0, reasoning: undefined },
};

function textoDe(m: Mensagem | undefined) {
  if (!m) return "";
  if (typeof m.content === "string") return m.content;
  return m.content.map((p) => (p.type === "text" ? String(p.text ?? "") : "")).join(" ");
}

function escolher(pergunta: string): { ferramenta: string; entrada: object } | null {
  const q = pergunta.toLowerCase();
  if (/volta|autom[aá]tic|para o cen|parar/.test(q)) return { ferramenta: "tocar_cenario", entrada: { id: "automatico" } };
  if (/enchente|transbord/.test(q) && /simul|toca|roda/.test(q)) return { ferramenta: "tocar_cenario", entrada: { id: "enchente" } };
  if (/cen[aá]rio|simul/.test(q)) return { ferramenta: "listar_cenarios", entrada: {} };
  if (/sa[uú]de|arduino|bridge|conect|ok\b|funcionando/.test(q)) return { ferramenta: "verificar_saude", entrada: {} };
  if (/hist[oó]ric|[uú]ltimos|tend[eê]ncia|subindo|descendo/.test(q)) return { ferramenta: "historico_recente", entrada: { segundos: 30 } };
  if (/pino|liga[cç]|pinagem/.test(q)) return { ferramenta: "explicar_projeto", entrada: { topico: "pinagem" } };
  if (/[ií]ndice|f[oó]rmula|calcul|faixa|como funciona/.test(q)) return { ferramenta: "explicar_projeto", entrada: { topico: "formula" } };
  if (/risco|agora|n[ií]vel|chuva|leitura/.test(q)) return { ferramenta: "ler_leitura_atual", entrada: {} };
  if (/projeto|equipe|o que [eé]/.test(q)) return { ferramenta: "explicar_projeto", entrada: { topico: "geral" } };
  return null;
}

// o resumo lê campos soltos do JSON de cada ferramenta; tipar cada saída aqui não ajuda um modelo de teste
/* eslint-disable @typescript-eslint/no-explicit-any */
function resumir(nome: string, saida: unknown): string {
  const s = saida as Record<string, any>;
  const cab = "**Modo de teste** (respostas simuladas, sem modelo de verdade).\n\n";
  switch (nome) {
    case "ler_leitura_atual":
      if (!s?.leitura) return cab + `Não há leitura agora: ${s?.aviso ?? "sem dados"}.`;
      return (
        cab +
        `Índice de **${s.leitura.indice_pct}%**, faixa ${s.leitura.faixa} (**${s.leitura.situacao}**, LED ${s.leitura.led}).\n\n` +
        `- Nível: ${s.leitura.nivel_cm} cm (${s.leitura.nivel_pct}%)\n- Chuva: ${s.leitura.chuva} (${s.leitura.chuva_pct}%)\n- Conta: ${s.leitura.conta}\n\nFonte: ${s.origem}, há ${s.ha_segundos} s.`
      );
    case "historico_recente":
      if (!s?.resumo) return cab + "Sem leituras nesse intervalo.";
      return cab + `Nos últimos ${s.resumo.leituras} s o índice foi de ${s.resumo.indice_min}% a ${s.resumo.indice_max}%, passando pelas faixas ${s.resumo.faixas_percorridas.join(" → ")}. O nível está ${s.resumo.tendencia}.`;
    case "verificar_saude":
      return cab + (s.tudo_ok ? `Tudo certo: ${s.origem}, última leitura há ${s.ultima_leitura_ha_s} s.` : `Encontrei problemas:\n\n${s.problemas.map((p: string) => `- ${p}`).join("\n")}`);
    case "listar_cenarios":
      return cab + "Cenários prontos:\n\n" + (s as any[]).map((c) => `- **${c.titulo}** (${c.duracao_s} s, faixas ${c.faixas.join(" → ")})`).join("\n");
    case "tocar_cenario":
      return cab + (!s.ok ? `Não deu para tocar: ${s.motivo}` : typeof s.cenario === "string" ? "Voltei ao rio automático do bridge simulado." : `Tocando **${s.cenario.titulo}** (${s.cenario.duracao_s} s). ${s.dica}`);
    case "explicar_projeto":
      return cab + `Trecho de ${s.fonte} sobre "${s.topico}":\n\n${String(s.texto).split("\n").slice(0, 14).join("\n")}`;
    default:
      return cab + "A ferramenta respondeu.";
  }
}

/* eslint-enable @typescript-eslint/no-explicit-any */

function fluxo(partes: Parte[]) {
  return { stream: simulateReadableStream({ chunks: partes as never[], initialDelayInMs: 150, chunkDelayInMs: 25 }) };
}

function texto(t: string): Parte[] {
  // em pedaços, para parecer streaming
  const pedacos = t.match(/[^]{1,18}(\s|$)|[^]+/g) ?? [t];
  return [{ type: "text-start", id: "t" }, ...pedacos.map((delta) => ({ type: "text-delta", id: "t", delta })), { type: "text-end", id: "t" }];
}

export function modeloFalso() {
  return new MockLanguageModelV4({
    provider: "falso",
    modelId: "respostas-prontas",
    doStream: async ({ prompt }) => {
      const msgs = prompt as unknown as Mensagem[];
      const ultima = msgs.at(-1);
      if (ultima?.role === "tool" && Array.isArray(ultima.content)) {
        const r = ultima.content.find((p) => p.type === "tool-result") as { toolName: string; output: { value: unknown } } | undefined;
        return fluxo([...texto(resumir(r?.toolName ?? "", r?.output?.value)), { type: "finish", finishReason: { unified: "stop", raw: undefined }, usage: uso }]);
      }
      const pergunta = textoDe([...msgs].reverse().find((m) => m.role === "user"));
      const escolha = escolher(pergunta);
      if (!escolha)
        return fluxo([
          ...texto(
            "**Modo de teste** (respostas simuladas). Experimentem: *qual o risco agora?*, *o Arduino está ok?*, *simula uma enchente* ou *como funciona o índice?*",
          ),
          { type: "finish", finishReason: { unified: "stop", raw: undefined }, usage: uso },
        ]);
      return fluxo([
        { type: "tool-call", toolCallId: `falso-${Date.now()}`, toolName: escolha.ferramenta, input: JSON.stringify(escolha.entrada) },
        { type: "finish", finishReason: { unified: "tool-calls", raw: undefined }, usage: uso },
      ]);
    },
  });
}
