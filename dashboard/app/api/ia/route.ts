import { APICallError, convertToModelMessages, createUIMessageStreamResponse, isStepCount, streamText, toUIMessageStream, type UIMessage } from "ai";
import { ferramentas } from "@/lib/ia/ferramentas";
import { INSTRUCOES } from "@/lib/ia/instrucoes";
import { configIA, criarModelo } from "@/lib/ia/modelo";

// Rota do agente da aba IA. Roda só no servidor: a chave do provedor nunca
// chega ao navegador. "falso: true" usa o modelo de respostas prontas.

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_MENSAGENS = 30;

function mensagemDeErro(e: unknown): string {
  const c = configIA();
  if (APICallError.isInstance(e)) {
    if (e.statusCode === 401 || e.statusCode === 403) return `O provedor recusou a chave. Confiram ${c.variavel} no dashboard/.env.local.`;
    if (e.statusCode === 402) return "O provedor diz que acabaram os créditos da conta.";
    if (e.statusCode === 404 || e.statusCode === 400) return `O provedor não aceitou o modelo "${c.modelo}". Confiram MODELO_IA no dashboard/.env.local.`;
    if (e.statusCode === 429) return "Muitos pedidos seguidos no provedor. Esperem alguns segundos e tentem de novo.";
    return `O provedor respondeu com erro ${e.statusCode ?? ""}. Tentem de novo.`;
  }
  return "Não consegui falar com o provedor de IA (sem internet?). Tentem de novo.";
}

export async function POST(req: Request) {
  let corpo: { messages?: UIMessage[]; falso?: boolean };
  try {
    corpo = await req.json();
  } catch {
    return Response.json({ erro: "pedido inválido" }, { status: 400 });
  }
  const falso = corpo.falso === true;
  const c = configIA();
  if (!falso && !c.configurado) {
    return Response.json({ erro: "sem-chave", provedor: c.provedor, variavel: c.variavel }, { status: 503 });
  }
  const mensagens = (corpo.messages ?? []).slice(-MAX_MENSAGENS);

  const result = streamText({
    model: criarModelo(falso),
    instructions: INSTRUCOES,
    messages: await convertToModelMessages(mensagens),
    tools: ferramentas,
    stopWhen: isStepCount(6),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream, tools: ferramentas, onError: mensagemDeErro }),
  });
}
