import type { Conexao } from "../fontes/tipos";

/** Endereço do WebSocket do backend Python (dashboard/backend, python -m backend). */
export const URL_BRIDGE = process.env.NEXT_PUBLIC_BRIDGE_URL ?? "ws://127.0.0.1:8787";

/** ?bridge=8788 na URL usa um segundo bridge local (WS_PORTA=8788), para
 *  testar sem derrubar o que está rodando. */
function urlDoBridge() {
  if (typeof location === "undefined") return URL_BRIDGE;
  const porta = new URLSearchParams(location.search).get("bridge");
  return porta && /^\d{2,5}$/.test(porta) ? `ws://127.0.0.1:${porta}` : URL_BRIDGE;
}

/** Cenário da aba Simulação tocando no backend simulado (backend/cenarios.py). */
export interface EstadoCenario {
  id: string | null;
  titulo?: string;
  passo?: number;
  total?: number;
  estado: "tocando" | "fim" | "automatico" | "indisponivel";
  nota?: string | null;
  motivo?: string;
}

/** Alertas por email (backend/alertas.py). */
export interface EstadoAlertas {
  destinatarios: string[];
  dispararSimulados: boolean;
  simulado: boolean;
  transporte: string;
  remetente: string;
  enviando: boolean;
  ultimoEnvio: { quando: number; assunto: string | null; ok: boolean; para: number; erro?: string } | null;
}

export type ComandoAlertas =
  | { acao: "adicionar" | "remover"; email: string }
  | { acao: "simulados"; valor: boolean }
  | { acao: "teste" };

type MsgBridge =
  | { tipo: "linha"; texto: string; hora: number }
  | { tipo: "conexao"; estado: "procurando" | "conectado" | "desconectado"; porta: string | null; mock: string | null }
  | ({ tipo: "cenario" } & EstadoCenario)
  | ({ tipo: "alertas" } & EstadoAlertas)
  | { tipo: "alertas-erro"; texto: string };

export interface OuvintesBridge {
  aoReceberLinha(texto: string): void;
  aoMudarConexao(conexao: Conexao): void;
  /** frase curta dizendo de onde vêm os dados, para o topo e os avisos */
  aoMudarOrigem?(origem: string): void;
  aoMudarCenario?(cenario: EstadoCenario): void;
  aoMudarAlertas?(alertas: EstadoAlertas): void;
  aoErroAlertas?(texto: string): void;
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
    ws = new WebSocket(urlDoBridge());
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
      else if (msg.tipo === "cenario") ouvintes.aoMudarCenario?.(msg);
      else if (msg.tipo === "alertas") ouvintes.aoMudarAlertas?.(msg);
      else if (msg.tipo === "alertas-erro") ouvintes.aoErroAlertas?.(msg.texto);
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
    /** id de um cenário, ou null para voltar ao rio automático */
    cenario(id: string | null) {
      if (ws?.readyState !== WebSocket.OPEN) return false;
      ws.send(JSON.stringify(id ? { tipo: "cenario", acao: "tocar", id } : { tipo: "cenario", acao: "parar" }));
      return true;
    },
    alertas(cmd: ComandoAlertas) {
      if (ws?.readyState !== WebSocket.OPEN) return false;
      ws.send(JSON.stringify({ tipo: "alertas", ...cmd }));
      return true;
    },
    parar() {
      vivo = false;
      clearTimeout(timer);
      ws?.close();
    },
  };
}
