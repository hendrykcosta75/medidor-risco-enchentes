import type { Faixa } from "./protocolo";

// Mesmos valores do bloco CONFIGURACAO do medidor_enchentes.ino.
export const CONFIG = {
  alturaMaximaCm: 20,
  comprimentoCm: 30,
  larguraCm: 20,
  pesoChuva: 0.3,
  chuvaAdcSeco: 1023,
  chuvaAdcMolhado: 250,
  chuvaMinimaPct: 10,
  limiares: [0, 20, 40, 60, 75, 90],
  histerese: 3,
} as const;

export interface InfoFaixa {
  faixa: Faixa;
  nome: string;
  /** traço do anel e gráficos, sobre branco */
  cor: string;
  /** texto sobre branco (contraste AA) */
  corTexto: string;
  /** clima do céu de fundo */
  ceu: "limpo" | "nublado" | "tempestade";
  led: string;
}

export const FAIXAS: Record<Faixa, InfoFaixa> = {
  1: { faixa: 1, nome: "Normal", cor: "#10B981", corTexto: "#047857", ceu: "limpo", led: "verde" },
  2: { faixa: 2, nome: "Normal, subindo", cor: "#84CC16", corTexto: "#4D7C0F", ceu: "limpo", led: "verde" },
  3: { faixa: 3, nome: "Atenção", cor: "#EAB308", corTexto: "#A16207", ceu: "nublado", led: "amarelo" },
  4: { faixa: 4, nome: "Alerta", cor: "#F97316", corTexto: "#C2410C", ceu: "nublado", led: "laranja" },
  5: { faixa: 5, nome: "Perigo", cor: "#EF4444", corTexto: "#B91C1C", ceu: "tempestade", led: "vermelho" },
  6: { faixa: 6, nome: "Transbordo", cor: "#DC2626", corTexto: "#B91C1C", ceu: "tempestade", led: "vermelho piscando" },
};

/** Ícone 3D (Fluent Emoji) de cada intensidade de chuva. */
export function iconeChuva(pct: number): string {
  if (pct <= 0) return "/icones/sun.png";
  if (pct < 35) return "/icones/sun_behind_rain_cloud.png";
  if (pct < 70) return "/icones/cloud_with_rain.png";
  return "/icones/cloud_with_lightning_and_rain.png";
}

/** Mesmos nomes do nomeChuva() do sketch. */
export function nomeChuva(pct: number): string {
  if (pct <= 0) return "Sem chuva";
  if (pct < 35) return "Chuva fraca";
  if (pct < 70) return "Chuva moderada";
  return "Chuva forte";
}

/** lerChuvaPct() do sketch: map() do ADC bruto para 0..100, com o corte mínimo. */
export function chuvaPctDoAdc(adc: number): number {
  const { chuvaAdcSeco: seco, chuvaAdcMolhado: molhado, chuvaMinimaPct } = CONFIG;
  const pct = Math.trunc(((adc - seco) * 100) / (molhado - seco));
  const limitado = Math.min(100, Math.max(0, pct));
  return limitado < chuvaMinimaPct ? 0 : limitado;
}

/** Parcela da chuva no índice, como na linha "nível X + chuva Y". */
export function parcelaChuva(chuvaPct: number): number {
  return Math.round(chuvaPct * CONFIG.pesoChuva);
}

/** calcularFaixa() do sketch, com histerese. Só a fonte simulada usa: com o
 *  Arduino ligado, a faixa que chega pela serial é a verdade. */
export function calcularFaixa(indice: number, atual: Faixa): Faixa {
  const L = CONFIG.limiares;
  let f = atual - 1;
  while (f < L.length - 1 && indice >= L[f + 1]) f++;
  while (f > 0 && indice < L[f] - CONFIG.histerese) f--;
  return (f + 1) as Faixa;
}

const nf1 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmt1 = (n: number) => nf1.format(n);
export const fmt2 = (n: number) => nf2.format(n);
