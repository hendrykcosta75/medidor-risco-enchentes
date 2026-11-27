import { z } from "zod";

// Blocos de interface que o agente pode pôr na conversa pela ferramenta
// mostrar_bloco. O modelo só escolhe o tipo e os dados; quem desenha é a aba
// (components/ia/Blocos.tsx), no estilo do painel. Tudo validado aqui.

const tom = z.enum(["info", "ok", "alerta", "erro"]);
const faixa = z.number().int().min(1).max(6);

export const esquemaBloco = z.discriminatedUnion("tipo", [
  z.object({
    tipo: z.literal("metricas"),
    titulo: z.string().max(60).optional(),
    itens: z
      .array(
        z.object({
          rotulo: z.string().max(40),
          valor: z.string().max(24).describe("o número ou texto curto, já formatado"),
          unidade: z.string().max(10).optional(),
          faixa: faixa.optional().describe("pinta o valor com a cor dessa faixa de risco"),
        }),
      )
      .min(1)
      .max(6),
  }),
  z.object({
    tipo: z.literal("faixas"),
    destacar: faixa.optional().describe("faixa a destacar (por exemplo, a atual)"),
    indice: z.number().min(0).max(100).optional().describe("marca este índice na régua"),
  }),
  z.object({
    tipo: z.literal("grafico"),
    titulo: z.string().max(60).optional(),
    serie: z.enum(["indice", "nivel", "chuva"]).describe("o que desenhar ao longo do tempo"),
    segundos: z.number().int().min(10).max(60).default(60),
  }),
  z.object({
    tipo: z.literal("passos"),
    titulo: z.string().max(60).optional(),
    passos: z.array(z.string().max(200)).min(1).max(8),
  }),
  z.object({
    tipo: z.literal("aviso"),
    tom,
    titulo: z.string().max(60),
    texto: z.string().max(400),
  }),
  z.object({
    tipo: z.literal("tabela"),
    titulo: z.string().max(60).optional(),
    colunas: z.array(z.string().max(30)).min(2).max(5),
    linhas: z.array(z.array(z.string().max(60))).min(1).max(12),
  }),
  z.object({
    tipo: z.literal("acoes"),
    acoes: z
      .array(z.object({ rotulo: z.string().max(40), pergunta: z.string().max(160).describe("o que é enviado ao clicar") }))
      .min(1)
      .max(4),
  }),
]);

export type Bloco = z.infer<typeof esquemaBloco>;

/** Ponto de um gráfico (o servidor completa os dados do bloco "grafico"). */
export interface PontoGrafico {
  haS: number;
  valor: number;
  faixa: number;
}

export type SaidaBloco = Bloco | (Extract<Bloco, { tipo: "grafico" }> & { pontos: PontoGrafico[]; unidade: string });
