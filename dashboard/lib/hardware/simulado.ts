import { PINOS_LED } from "./protocolo";
import type { FonteHardware, OuvintesHardware } from "./tipos";

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Imita o teste_hardware.ino: as mesmas linhas, os mesmos tempos (cada LED
 * fica 1,2 s aceso na sequência) e a mesma trava do loop() enquanto um teste
 * roda. Serve para desenhar e ensaiar a aba de testes sem o Uno.
 */
export class HardwareSimulado implements FonteHardware {
  readonly tipo = "simulada" as const;
  private ouvintes: OuvintesHardware | null = null;
  private ocupado: Promise<void> = Promise.resolve();
  private ledsFixos = false;
  private vivo = false;
  private t = 0;
  private molhado = 0; // 0..1, sobe quando "chove" na placa

  iniciar(ouvintes: OuvintesHardware) {
    this.ouvintes = ouvintes;
    this.vivo = true;
    ouvintes.aoMudarConexao("conectando");
    const boot = setTimeout(() => {
      if (!this.vivo) return;
      ouvintes.aoMudarConexao("conectado");
      this.fila(async () => {
        this.linha("");
        this.linha("=== Teste de hardware - Medidor de Enchentes ===");
        await this.testarLeds();
        this.linha("Buzzer nao testado no boot: use o comando b.");
        this.linha("Lendo sensores a cada 1 s. Aproxime a mao do HC-SR04 e");
        this.linha("encoste o dedo/molhe a placa do sensor de chuva para ver variar.");
        this.ajuda();
      });
    }, 1200);
    const intervalo = setInterval(() => this.fila(async () => this.mostrarLeitura()), 1000);
    return () => {
      this.vivo = false;
      clearTimeout(boot);
      clearInterval(intervalo);
      this.ouvintes = null;
    };
  }

  /** Como o Serial.read() do sketch: cada caractere é um comando ("aa" = dois). */
  enviar(comando: string) {
    for (const c of comando.trim().toLowerCase()) this.comando(c);
  }

  private comando(c: string) {
    if (!c) return;
    this.fila(async () => {
      if (c === "l") {
        this.ledsFixos = false;
        await this.testarLeds();
      } else if (c === "a") {
        this.ledsFixos = !this.ledsFixos;
        this.linha(this.ledsFixos ? "Todos os LEDs LIGADOS (a apaga)" : "LEDs apagados");
      } else if (c === "d") {
        this.ledsFixos = false;
        this.linha("=== Diagnostico dos LEDs (pull-up) ===");
        this.linha("pino  leitura");
        for (const p of PINOS_LED) this.linha(`D${p}    conduz (caminho ate o GND ok)`);
      } else if (c >= "1" && c <= "6") {
        this.ledsFixos = false;
        this.linha(`LED do pino D${PINOS_LED[Number(c) - 1]} ligado (aperte outro numero para trocar, 'a' apaga)`);
      } else if (c === "u") {
        this.linha("=== Diagnostico do HC-SR04 ===");
        this.linha("D9:  1023");
        this.linha("D10: 14");
        this.linha("ECHO esta no D10, TRIG no D9 (ligacao do codigo).");
        this.linha("Use um obstaculo a 10-30 cm (abaixo de ~2 cm o sensor nao mede).");
      } else if (c === "b") {
        this.linha("TESTE buzzer: 3 bips...");
        await espera(1200);
        this.linha("TESTE buzzer: fim");
      } else if (c === "r") {
        this.mostrarLeitura();
      } else if (c === "h") {
        this.ajuda();
      }
    });
  }

  // os comandos rodam um de cada vez, como no loop() do Arduino
  private fila(tarefa: () => Promise<void> | void) {
    this.ocupado = this.ocupado.then(async () => {
      if (this.vivo) await tarefa();
    });
  }

  private linha(texto: string) {
    this.ouvintes?.aoReceberLinha(texto);
  }

  private async testarLeds() {
    this.linha("TESTE LEDs: um por um, D7 a D2...");
    for (const p of PINOS_LED) {
      this.linha(`  LED no pino D${p}`);
      await espera(1200);
    }
    this.linha("TESTE LEDs: todos juntos...");
    await espera(800);
    this.linha("TESTE LEDs: fim");
  }

  private mostrarLeitura() {
    this.t += 1;
    // mão passando na frente do sensor de vez em quando
    const base = 14 + 2.5 * Math.sin(this.t / 9);
    const mao = Math.sin(this.t / 23) > 0.92 ? -9 : 0;
    const dist = Math.max(2.5, base + mao + (Math.random() - 0.5) * 0.4);
    // placa molha e seca devagar
    if (Math.random() < 0.03) this.molhado = 0.6 + Math.random() * 0.4;
    this.molhado = Math.max(0, this.molhado - 0.02);
    const adc = Math.round(1020 - this.molhado * 770 + (Math.random() - 0.5) * 6);
    this.linha(`dist=${dist.toFixed(1)}cm  chuva_adc=${adc} (seco ~1023, molhado ~300, cabo solto = 0 ou valor fixo estranho)`);
  }

  private ajuda() {
    this.linha("Comandos: l=teste LEDs  1-6=segura um LED  a=acende todos  d=diagnostico  u=ultrassonico  b=buzzer  r=leitura  h=ajuda");
  }
}
