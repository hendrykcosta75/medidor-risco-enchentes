import { conectarBridge } from "../bridge/cliente";
import type { FonteHardware, OuvintesHardware } from "./tipos";

/** Aba Saúde ligada ao Uno real pelo bridge/: linhas do teste_hardware
 *  chegam, comandos de um caractere vão. */
export class HardwareWebSocket implements FonteHardware {
  readonly tipo = "websocket" as const;
  private enviarAtual: (texto: string) => void = () => {};

  iniciar(ouvintes: OuvintesHardware) {
    const b = conectarBridge(ouvintes);
    this.enviarAtual = b.enviar;
    return () => {
      this.enviarAtual = () => {};
      b.parar();
    };
  }

  enviar(comando: string) {
    this.enviarAtual(comando);
  }
}
