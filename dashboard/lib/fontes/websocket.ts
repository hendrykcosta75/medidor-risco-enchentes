import { conectarBridge } from "../bridge/cliente";
import { parseLinha } from "../protocolo";
import type { FonteSensor, OuvintesFonte } from "./tipos";

/** Leituras do medidor_enchentes.ino vindas do bridge/. Linhas que não são
 *  DADOS (boot, cabeçalho, teste_hardware) são ignoradas. */
export class FonteWebSocket implements FonteSensor {
  readonly tipo = "websocket" as const;

  iniciar(ouvintes: OuvintesFonte) {
    const b = conectarBridge({
      aoReceberLinha(texto) {
        const l = parseLinha(texto);
        if (l) ouvintes.aoReceber(l);
        else ouvintes.aoLinhaIgnorada?.(texto);
      },
      aoMudarConexao: ouvintes.aoMudarConexao,
      aoMudarOrigem: ouvintes.aoMudarOrigem,
    });
    return b.parar;
  }
}
