import { CONFIG, calcularFaixa } from "../faixas";
import { formatarLinha, parseLinha, type Faixa, type Leitura } from "../protocolo";
import type { FonteSensor, OuvintesFonte } from "./tipos";

export type ModoDemo =
  | { tipo: "auto" }
  | { tipo: "faixa"; faixa: Faixa }
  | { tipo: "sem-dados" }
  | { tipo: "desconectado" };

// Alvo (nível %, chuva %) que cai no meio de cada faixa.
const ALVO_FAIXA: Record<Faixa, [number, number]> = {
  1: [8, 0],
  2: [26, 15],
  3: [42, 40],
  4: [56, 45],
  5: [72, 40],
  6: [92, 85],
};

const INTERVALO_MS = 1000;
const BOOT_MS = 2200; // ao abrir a porta o Uno reinicia e fica ~2 s sem dados

/**
 * Gera leituras no formato do Arduino: nível subindo e descendo devagar,
 * rajadas de chuva e a faixa com a mesma histerese do sketch. Cada leitura
 * vira a linha "DADOS;..." e passa pelo parser, como a serial de verdade.
 */
export class FonteSimulada implements FonteSensor {
  readonly tipo = "simulada" as const;
  private modo: ModoDemo = { tipo: "auto" };
  private ouvintes: OuvintesFonte | null = null;

  private t = 0;
  private nivelCm = 6;
  private chuva = 0; // 0..100, antes do corte de CHUVA_MINIMA_PCT
  private rajada: { pico: number; inicio: number; duracao: number } | null = null;
  private faixa: Faixa = 1;

  iniciar(ouvintes: OuvintesFonte) {
    this.ouvintes = ouvintes;
    ouvintes.aoMudarConexao("conectando");
    const timers: ReturnType<typeof setTimeout>[] = [];
    timers.push(setTimeout(() => this.modo.tipo !== "desconectado" && ouvintes.aoMudarConexao("conectado"), 400));
    let intervalo: ReturnType<typeof setInterval> | undefined;
    timers.push(
      setTimeout(() => {
        this.passo();
        intervalo = setInterval(() => this.passo(), INTERVALO_MS);
      }, BOOT_MS),
    );
    return () => {
      timers.forEach(clearTimeout);
      if (intervalo) clearInterval(intervalo);
      this.ouvintes = null;
    };
  }

  getModo() {
    return this.modo;
  }

  setModo(modo: ModoDemo) {
    const antes = this.modo.tipo;
    this.modo = modo;
    if (modo.tipo === "desconectado") this.ouvintes?.aoMudarConexao("desconectado");
    else if (antes === "desconectado") this.ouvintes?.aoMudarConexao("conectado");
    if (modo.tipo === "faixa") this.passo(); // responde na hora no controle de demo
  }

  private passo() {
    this.t += 1;
    if (this.modo.tipo === "sem-dados" || this.modo.tipo === "desconectado") return;
    if (this.modo.tipo === "faixa") this.passoForcado(this.modo.faixa);
    else this.passoAuto();
    this.emitir();
  }

  private passoAuto() {
    // rajadas de chuva: começam ao acaso, sobem rápido e somem devagar
    if (!this.rajada && Math.random() < 1 / 22) {
      this.rajada = { pico: 35 + Math.random() * 65, inicio: this.t, duracao: 18 + Math.random() * 30 };
    }
    let alvoChuva = 0;
    if (this.rajada) {
      const p = (this.t - this.rajada.inicio) / this.rajada.duracao;
      if (p >= 1) this.rajada = null;
      else alvoChuva = this.rajada.pico * (p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8) * (0.85 + Math.random() * 0.3);
    }
    this.chuva += (alvoChuva - this.chuva) * 0.35;

    // o rio sobe e desce num ciclo de ~3 min; a chuva empurra para cima
    const ciclo = 10.5 + 9 * Math.sin((2 * Math.PI * this.t) / 180 - Math.PI / 2);
    const alvoNivel = Math.min(21, ciclo + this.chuva * 0.03);
    this.nivelCm += (alvoNivel - this.nivelCm) * 0.08 + (Math.random() - 0.5) * 0.12;
  }

  private passoForcado(f: Faixa) {
    const [nivelPct, chuvaPct] = ALVO_FAIXA[f];
    const alvoCm = (nivelPct / 100) * CONFIG.alturaMaximaCm;
    this.nivelCm += (alvoCm - this.nivelCm) * 0.6 + (Math.random() - 0.5) * 0.1;
    this.chuva += (chuvaPct - this.chuva) * 0.6;
  }

  private emitir() {
    const nivelCm = Math.max(0, this.nivelCm);
    const nivelPct = clamp(Math.round((nivelCm * 100) / CONFIG.alturaMaximaCm), 0, 100);
    let chuvaPct = clamp(Math.round(this.chuva), 0, 100);
    if (chuvaPct < CONFIG.chuvaMinimaPct) chuvaPct = 0;
    const indice = clamp(Math.round(nivelPct + chuvaPct * CONFIG.pesoChuva), 0, 100);
    this.faixa = calcularFaixa(indice, this.faixa);
    const volumeL = (nivelCm * CONFIG.comprimentoCm * CONFIG.larguraCm) / 1000;

    const bruta: Leitura = { nivelCm, nivelPct, volumeL, chuvaPct, indice, faixa: this.faixa };
    const leitura = parseLinha(formatarLinha(bruta));
    if (leitura) this.ouvintes?.aoReceber(leitura);
  }
}

function clamp(v: number, a: number, b: number) {
  return Math.min(b, Math.max(a, v));
}
