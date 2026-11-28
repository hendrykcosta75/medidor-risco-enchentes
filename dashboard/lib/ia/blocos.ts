// Tipos dos blocos de interface que o agente põe na conversa (ferramenta
// mostrar_bloco). Quem valida é o backend (backend/ia/blocos.py); aqui ficam só
// os formatos que a aba desenha (components/ia/Blocos.tsx).

type Tom = "info" | "ok" | "alerta" | "erro";

export type Bloco =
  | { tipo: "metricas"; titulo?: string; itens: { rotulo: string; valor: string; unidade?: string; faixa?: number }[] }
  | { tipo: "faixas"; destacar?: number; indice?: number }
  | { tipo: "grafico"; titulo?: string; serie: "indice" | "nivel" | "chuva"; segundos: number }
  | { tipo: "passos"; titulo?: string; passos: string[] }
  | { tipo: "aviso"; tom: Tom; titulo: string; texto: string }
  | { tipo: "tabela"; titulo?: string; colunas: string[]; linhas: string[][] }
  | { tipo: "acoes"; acoes: { rotulo: string; pergunta: string }[] };

/** Ponto de um gráfico (o backend completa os dados do bloco "grafico"). */
export interface PontoGrafico {
  haS: number;
  valor: number;
  faixa: number;
}

export type SaidaBloco = Bloco | (Extract<Bloco, { tipo: "grafico" }> & { pontos: PontoGrafico[]; unidade: string });
