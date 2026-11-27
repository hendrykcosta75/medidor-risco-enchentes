// Cenários prontos da aba Simulação. Cada um descreve, segundo a segundo, o
// que os sensores veem (altura real da água e chuva bruta); o firmware.mjs
// transforma isso nas linhas DADOS que o Uno mandaria. O bridge simulado
// (MOCK=1) toca essas linhas no lugar do rio automático, e a aba Simulação
// usa a mesma conta para desenhar a prévia de cada cartão.

import { criarFirmware } from "./firmware.mjs";

// ondulação pequena da água, sempre igual (os cenários são reprodutíveis)
const onda = (t) => 0.12 * Math.sin(t * 1.7) + 0.06 * Math.sin(t * 3.1 + 1);
const rampa = (a, b, k) => a + (b - a) * Math.min(1, Math.max(0, k));
const suave = (k) => {
  const x = Math.min(1, Math.max(0, k));
  return x * x * (3 - 2 * x);
};

/**
 * passos: [{ nivelCm, chuvaPct, perdida?, nota? }], um por segundo.
 * nivelCm null = HC-SR04 sem eco; perdida = a linha não chega ao notebook.
 */
export const CENARIOS = [
  {
    id: "seco",
    titulo: "Seco e normal",
    resumo: "Rio baixo e parado, sem chuva. Algumas gotas soltas ficam abaixo de 10% e contam como zero.",
    testa: ["faixa 1", "corte da chuva < 10%"],
    passos: () =>
      Array.from({ length: 30 }, (_, t) => ({
        nivelCm: 3 + onda(t),
        chuvaPct: t >= 10 && t < 20 ? 4 + 4 * Math.sin(t) : 0,
        nota: t === 10 ? "gotas soltas (< 10%)" : undefined,
      })),
  },
  {
    id: "chuva-fraca",
    titulo: "Chuva fraca subindo",
    resumo: "Começa a chover de leve e o rio sobe devagar: passa da faixa 1 para a 2 e chega na 3.",
    testa: ["faixas 1 → 3", "chuva fraca"],
    passos: () =>
      Array.from({ length: 50 }, (_, t) => {
        const k = t / 49;
        return {
          nivelCm: rampa(3, 7.2, suave(k)) + onda(t),
          chuvaPct: t < 5 ? 0 : rampa(12, 30, (t - 5) / 40),
          nota: t === 5 ? "começa a chuva" : undefined,
        };
      }),
  },
  {
    id: "chuva-forte",
    titulo: "Chuva forte, nível médio",
    resumo: "O rio fica na metade. Uma chuva forte soma até 30 pontos e empurra a faixa para cima sem o rio subir.",
    testa: ["peso da chuva 0,30", "faixas 3 → 5 → 3"],
    passos: () =>
      Array.from({ length: 50 }, (_, t) => {
        let chuva = 0;
        if (t >= 8 && t < 18) chuva = rampa(15, 95, (t - 8) / 9);
        else if (t >= 18 && t < 34) chuva = 95 - 3 * Math.abs(Math.sin(t));
        else if (t >= 34 && t < 40) chuva = rampa(95, 0, (t - 34) / 5);
        return {
          nivelCm: 9.6 + onda(t) * 0.6,
          chuvaPct: chuva,
          nota: t === 8 ? "chuva forte" : t === 34 ? "a chuva para" : undefined,
        };
      }),
  },
  {
    id: "enchente",
    titulo: "Enchente rápida",
    resumo: "Tempestade e o rio sobe rápido até passar dos 20 cm: faixa 6, LED piscando e buzzer.",
    testa: ["faixa 6", "alarme", "nível 100%"],
    passos: () =>
      Array.from({ length: 45 }, (_, t) => {
        const k = t / 32;
        return {
          nivelCm: rampa(6, 20.8, k * k) + onda(t),
          chuvaPct: t < 3 ? 20 : rampa(60, 92, t / 20),
          nota: t === 33 ? "transbordo" : undefined,
        };
      }),
  },
  {
    id: "escoamento",
    titulo: "Escoamento depois da chuva",
    resumo: "A chuva para e a água escoa. O índice cai de uma vez sem a chuva e a faixa desce passo a passo.",
    testa: ["faixas 6 → 1", "histerese na descida"],
    passos: () =>
      Array.from({ length: 80 }, (_, t) => ({
        nivelCm: 3 + 16 * Math.exp(-t / 18) + onda(t),
        chuvaPct: t < 6 ? rampa(70, 30, t / 5) : t < 10 ? rampa(30, 0, (t - 6) / 3) : 0,
        nota: t === 0 ? "fim da chuva" : t === 10 ? "sem chuva" : undefined,
      })),
  },
  {
    id: "fronteira",
    titulo: "Fronteira entre faixas",
    resumo: "O índice fica rondando os 40 sem chuva. Sobe para a faixa 3 em 40 e só volta para a 2 abaixo de 37.",
    testa: ["histerese de 3", "limiar 40"],
    passos: () => {
      // índice alvo, mantido 5 s cada para o filtro do sensor assentar
      const alvos = [36, 38, 39, 40, 39, 38, 37, 38, 40, 36, 38, 39, 40];
      const passos = [];
      alvos.forEach((a) => {
        for (let s = 0; s < 5; s++)
          passos.push({ nivelCm: (a * 20) / 100, chuvaPct: 0, nota: s === 0 ? `índice ${a}` : undefined });
      });
      return passos;
    },
  },
  {
    id: "sem-eco",
    titulo: "Sensor sem eco e leitura perdida",
    resumo: "O HC-SR04 perde o eco e o nível fica congelado enquanto a chuva muda. Depois as linhas param de chegar por 8 s.",
    testa: ["nível congelado", "aviso “sem dados”", "volta sozinho"],
    passos: () =>
      Array.from({ length: 40 }, (_, t) => {
        if (t < 8) return { nivelCm: 6 + onda(t), chuvaPct: 0 };
        if (t < 20) return { nivelCm: null, chuvaPct: rampa(0, 45, (t - 8) / 8), nota: t === 8 ? "sem eco" : undefined };
        if (t < 28) return { nivelCm: 6.4, chuvaPct: 45, perdida: true, nota: t === 20 ? "linhas perdidas" : undefined };
        return { nivelCm: 6.4 + onda(t), chuvaPct: 45, nota: t === 28 ? "volta" : undefined };
      }),
  },
];

/**
 * Roda o cenário num Uno recém-ligado. Devolve um item por segundo:
 * { linha (null = não chega), leitura, nota, semEco }.
 */
export function rodarCenario(cenario) {
  const fw = criarFirmware();
  return cenario.passos().map((p) => {
    const r = fw.passo(p);
    return {
      linha: p.perdida || !r ? null : r.linha,
      leitura: r ? r.leitura : null,
      nota: p.nota ?? null,
      semEco: p.nivelCm === null,
      perdida: !!p.perdida,
    };
  });
}

export const acharCenario = (id) => CENARIOS.find((c) => c.id === id) ?? null;
