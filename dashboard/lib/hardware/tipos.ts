import type { Conexao } from "../fontes/tipos";

export interface OuvintesHardware {
  aoReceberLinha(linha: string): void;
  aoMudarConexao(conexao: Conexao): void;
  aoMudarOrigem?(origem: string): void;
}

/**
 * Conversa com o sketch teste_hardware: recebe as linhas da serial e manda
 * comandos de um caractere. O bridge/ repassa as linhas e os comandos pelo
 * WebSocket (HardwareWebSocket); com ?simulada entra o HardwareSimulado.
 */
export interface FonteHardware {
  readonly tipo: "simulada" | "websocket";
  iniciar(ouvintes: OuvintesHardware): () => void;
  enviar(comando: string): void;
}
