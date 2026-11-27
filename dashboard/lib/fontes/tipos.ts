import type { Leitura } from "../protocolo";

/** Estado do transporte, sem contar a idade da última leitura. */
export type Conexao = "conectando" | "conectado" | "desconectado";

export interface OuvintesFonte {
  aoReceber(leitura: Leitura): void;
  aoMudarConexao(conexao: Conexao): void;
}

/**
 * Uma origem de leituras. Na fase 1 só existe a simulada; na fase 2 entra
 * uma FonteWebSocket (ws://localhost:8787, servida pelo bridge/) com a mesma
 * interface, e o resto do painel não muda.
 */
export interface FonteSensor {
  readonly tipo: "simulada" | "websocket";
  /** Começa a emitir. Devolve a função que para tudo. */
  iniciar(ouvintes: OuvintesFonte): () => void;
}
