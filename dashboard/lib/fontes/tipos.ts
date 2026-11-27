import type { Leitura } from "../protocolo";

/** Estado do transporte, sem contar a idade da última leitura. */
export type Conexao = "conectando" | "conectado" | "desconectado";

export interface OuvintesFonte {
  aoReceber(leitura: Leitura): void;
  aoMudarConexao(conexao: Conexao): void;
  /** de onde vêm os dados ("Arduino em /dev/cu.usbmodem1401", "bridge desligado") */
  aoMudarOrigem?(origem: string): void;
  /** linha da serial que não é DADOS (outro sketch gravado, boot) */
  aoLinhaIgnorada?(linha: string): void;
}

/**
 * Uma origem de leituras: a FonteWebSocket (ws://localhost:8787, servida
 * pelo bridge/) ou a FonteSimulada (?simulada), com a mesma interface.
 */
export interface FonteSensor {
  readonly tipo: "simulada" | "websocket";
  /** Começa a emitir. Devolve a função que para tudo. */
  iniciar(ouvintes: OuvintesFonte): () => void;
}
