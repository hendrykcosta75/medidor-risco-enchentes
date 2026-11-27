import type { Conexao } from "../fontes/tipos";

/** Endereço do bridge/ (node bridge/index.mjs). */
export const URL_BRIDGE = process.env.NEXT_PUBLIC_BRIDGE_URL ?? "ws://127.0.0.1:8787";

type MsgBridge =
  | { tipo: "linha"; texto: string; hora: number }
  | { tipo: "conexao"; estado: "procurando" | "conectado" | "desconectado"; porta: string | null; mock: string | null };

export interface OuvintesBridge {
  aoReceberLinha(texto: string): void;
  aoMudarConexao(conexao: Conexao): void;
  /** frase curta dizendo de onde vêm os dados, para o topo e os avisos */
  aoMudarOrigem?(origem: string): void;
}

/**
 * Conexão com o bridge por WebSocket, com reconexão (1 s, 2 s, 4 s… até 5 s).
 * "conectado" só quando o WebSocket está aberto E o bridge está com a placa;
 * bridge desligado, sem placa ou cabo solto viram "desconectado".
 */
export function conectarBridge(ouvintes: OuvintesBridge) {
  let ws: WebSocket | null = null;
  let vivo = true;
  let espera = 1000;
  let timer: ReturnType<typeof setTimeout> | undefined;

  ouvintes.aoMudarConexao("conectando");
  ouvintes.aoMudarOrigem?.("procurando o bridge");

  const abrir = () => {
    if (!vivo) return;
    ws = new WebSocket(URL_BRIDGE);
    ws.onopen = () => {
      espera = 1000;
    };
    ws.onmessage = (e) => {
      let msg: MsgBridge;
      try {
        msg = JSON.parse(String(e.data));
      } catch {
        return;
      }
      if (msg.tipo === "linha") ouvintes.aoReceberLinha(msg.texto);
      else if (msg.tipo === "conexao") {
        ouvintes.aoMudarConexao(msg.estado === "conectado" ? "conectado" : "desconectado");
        ouvintes.aoMudarOrigem?.(
          msg.mock
            ? `bridge simulado (MOCK=${msg.mock})`
            : msg.estado === "conectado"
              ? `Arduino em ${msg.porta}`
              : msg.estado === "procurando"
                ? "bridge sem Arduino"
                : `Arduino desconectado de ${msg.porta}`,
        );
      }
    };
    ws.onclose = () => {
      if (!vivo) return;
      ouvintes.aoMudarConexao("desconectado");
      ouvintes.aoMudarOrigem?.("bridge desligado");
      timer = setTimeout(abrir, espera);
      espera = Math.min(5000, espera * 2);
    };
  };
  abrir();

  return {
    enviar(texto: string) {
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ tipo: "comando", texto }));
    },
    parar() {
      vivo = false;
      clearTimeout(timer);
      ws?.close();
    },
  };
}
