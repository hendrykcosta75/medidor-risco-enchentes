import type { Conexao } from "../fontes/tipos";

export interface OuvintesHardware {
  aoReceberLinha(linha: string): void;
  aoMudarConexao(conexao: Conexao): void;
}

/**
 * Conversa com o sketch teste_hardware: recebe as linhas da serial e manda
 * comandos de um caractere. Na fase 1 só existe a simulada; na fase 2 o
 * bridge/ repassa as linhas e os comandos pelo WebSocket.
 */
export interface FonteHardware {
  readonly tipo: "simulada" | "websocket";
  iniciar(ouvintes: OuvintesHardware): () => void;
  enviar(comando: string): void;
}
