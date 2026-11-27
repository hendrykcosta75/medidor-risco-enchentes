import "server-only";

// O agente fala com o mesmo bridge que o painel (bridge/index.mjs), pelo
// WebSocket, do lado do servidor. Ele só lê o que o bridge já manda e pede
// cenários; nunca abre a porta serial nem manda comandos ao Uno.

const URL_BRIDGE = process.env.BRIDGE_URL ?? process.env.NEXT_PUBLIC_BRIDGE_URL ?? "ws://127.0.0.1:8787";

export interface LinhaBridge {
  texto: string;
  hora: number;
}

export interface ConexaoBridge {
  estado: "procurando" | "conectado" | "desconectado";
  porta: string | null;
  mock: string | null;
}

export interface CenarioBridge {
  id: string | null;
  titulo?: string;
  passo?: number;
  total?: number;
  estado: "tocando" | "fim" | "automatico" | "indisponivel";
  nota?: string | null;
  motivo?: string;
}

export interface Retrato {
  alcancavel: boolean;
  url: string;
  conexao: ConexaoBridge | null;
  cenario: CenarioBridge | null;
  /** o bridge reenvia as últimas 60 linhas a quem conecta */
  linhas: LinhaBridge[];
}

type Msg =
  | ({ tipo: "linha" } & LinhaBridge)
  | ({ tipo: "conexao" } & ConexaoBridge)
  | ({ tipo: "cenario" } & CenarioBridge);

/**
 * Abre o WebSocket, junta o que o bridge manda ao conectar (estado, cenário e
 * o histórico) e fecha. `depois` roda com o socket aberto, para pedir algo.
 */
function conversar(ms: number, depois?: (ws: WebSocket, ret: Retrato) => void): Promise<Retrato> {
  return new Promise((resolve) => {
    const ret: Retrato = { alcancavel: false, url: URL_BRIDGE, conexao: null, cenario: null, linhas: [] };
    let ws: WebSocket;
    try {
      ws = new WebSocket(URL_BRIDGE);
    } catch {
      resolve(ret);
      return;
    }
    const fim = () => {
      clearTimeout(timer);
      try {
        ws.close();
      } catch {}
      resolve(ret);
    };
    const timer = setTimeout(fim, ms);
    ws.onopen = () => {
      ret.alcancavel = true;
      depois?.(ws, ret);
    };
    ws.onerror = () => fim();
    ws.onmessage = (e) => {
      let m: Msg;
      try {
        m = JSON.parse(String(e.data));
      } catch {
        return;
      }
      if (m.tipo === "linha") ret.linhas.push({ texto: m.texto, hora: m.hora });
      else if (m.tipo === "conexao") ret.conexao = { estado: m.estado, porta: m.porta, mock: m.mock };
      else if (m.tipo === "cenario") ret.cenario = { ...m };
    };
  });
}

/** Retrato do bridge agora: conexão com o Uno, cenário e as linhas recentes. */
export function lerBridge(): Promise<Retrato> {
  return conversar(600);
}

/** Pede ao bridge simulado para tocar um cenário (id) ou voltar ao automático (null). */
export function pedirCenario(id: string | null): Promise<Retrato> {
  return conversar(900, (ws) => {
    ws.send(JSON.stringify(id ? { tipo: "cenario", acao: "tocar", id } : { tipo: "cenario", acao: "parar" }));
  });
}
