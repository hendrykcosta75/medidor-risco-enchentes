// Arduino de mentira para o bridge (MOCK=1 ou MOCK=teste). Escreve as mesmas
// linhas que os sketches escrevem na serial, então o painel não sabe a
// diferença. Serve para apresentar ou desenvolver sem a placa.

import { rodarCenario } from "./cenarios.mjs";

const ALTURA_CM = 20;
const VOLUME_POR_CM = (30 * 20) / 1000; // reservatório de 30 × 20 cm, em litros
const LIMIARES = [0, 20, 40, 60, 75, 90];
const HISTERESE = 3;
const PINOS = [7, 6, 5, 4, 3, 2];

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

function faixaCom(indice, atual) {
  let f = atual - 1;
  while (f < LIMIARES.length - 1 && indice >= LIMIARES[f + 1]) f++;
  while (f > 0 && indice < LIMIARES[f] - HISTERESE) f--;
  return f + 1;
}

/**
 * medidor_enchentes.ino: uma linha DADOS por segundo, rio sobe e desce.
 * tocarCenario() troca o rio automático por um cenário da aba Simulação
 * (bridge/cenarios.mjs) e, no fim, segura o último estado até pararCenario().
 */
function medidor(linha, aoMudarCenario = () => {}) {
  let t = 0;
  let faixa = 1;
  let rajada = 0;
  let cenario = null; // { id, titulo, passos, i }
  setTimeout(() => {
    linha("Medidor de enchentes pronto.");
    linha("DADOS;nivel_cm;nivel_pct;volume_l;chuva_pct;indice;faixa");
  }, 1500);

  const avisar = () =>
    aoMudarCenario(
      cenario
        ? {
            id: cenario.id,
            titulo: cenario.titulo,
            passo: Math.min(cenario.i, cenario.passos.length),
            total: cenario.passos.length,
            estado: cenario.i >= cenario.passos.length ? "fim" : "tocando",
            nota: cenario.passos[Math.min(cenario.i, cenario.passos.length) - 1]?.nota ?? null,
          }
        : { id: null, estado: "automatico" },
    );

  const id = setInterval(() => {
    if (cenario) {
      const { passos } = cenario;
      // no fim, repete o último segundo como o Uno faria com o rio parado
      const p = passos[Math.min(cenario.i, passos.length - 1)];
      if (p.linha) linha(p.linha);
      if (cenario.i < passos.length) {
        cenario.i += 1;
        avisar();
      }
      return;
    }
    t += 1;
    if (Math.random() < 0.04) rajada = 50 + Math.random() * 50;
    rajada = Math.max(0, rajada - 2);
    const chuva = Math.round(Math.max(0, Math.min(100, rajada + 10 * Math.sin(t / 17))));
    const nivelCm = Math.max(0, Math.min(ALTURA_CM, 10 + 8.5 * Math.sin(t / 40) + chuva / 30));
    const nivelPct = Math.round((nivelCm / ALTURA_CM) * 100);
    const indice = Math.min(100, nivelPct + Math.round(chuva * 0.3));
    faixa = faixaCom(indice, faixa);
    linha(`DADOS;${nivelCm.toFixed(1)};${nivelPct};${(nivelCm * VOLUME_POR_CM).toFixed(2)};${chuva};${indice};${faixa}`);
  }, 1000);

  return {
    parar: () => clearInterval(id),
    enviar: () => true,
    tocarCenario(c) {
      const passos = rodarCenario(c);
      // o último segundo que chega de verdade é o que fica repetindo no fim
      const ultimo = [...passos].reverse().find((p) => p.linha);
      cenario = { id: c.id, titulo: c.titulo, passos: passos.map((p, i) => (i === passos.length - 1 && !p.linha ? ultimo : p)), i: 0 };
      avisar();
    },
    pararCenario() {
      cenario = null;
      avisar();
    },
    estadoCenario: () => cenario,
  };
}

/** teste_hardware.ino: leitura a cada 1 s e resposta aos comandos. */
function teste(linha) {
  let fila = Promise.resolve();
  let t = 0;
  let todos = false;
  const emFila = (tarefa) => (fila = fila.then(tarefa));
  const testarLeds = async () => {
    linha("TESTE LEDs: um por um, D7 a D2...");
    for (const p of PINOS) {
      linha(`  LED no pino D${p}`);
      await espera(1200);
    }
    linha("TESTE LEDs: todos juntos...");
    await espera(800);
    linha("TESTE LEDs: fim");
  };
  const ajuda = () =>
    linha("Comandos: l=teste LEDs  1-6=segura um LED  a=acende todos  d=diagnostico  u=ultrassonico  b=buzzer  r=leitura  h=ajuda");
  const leitura = () => {
    t += 1;
    const dist = 14 + 2.5 * Math.sin(t / 9) + (Math.random() - 0.5) * 0.4;
    const adc = Math.round(1015 + (Math.random() - 0.5) * 8);
    linha(`dist=${dist.toFixed(1)}cm  chuva_adc=${adc} (seco ~1023, molhado ~300, cabo solto = 0 ou valor fixo estranho)`);
  };

  emFila(async () => {
    await espera(1500);
    linha("=== Teste de hardware - Medidor de Enchentes ===");
    await testarLeds();
    ajuda();
  });
  const id = setInterval(() => emFila(leitura), 1000);

  // como o Serial.read() do sketch: cada caractere é um comando ("aa" = dois)
  const enviar = (texto) => {
    for (const c of texto.trim().toLowerCase()) comando(c);
    return true;
  };
  const comando = (c) => {
    if (!c) return true;
    emFila(async () => {
      if (c === "l") await testarLeds();
      else if (c === "a") {
        todos = !todos;
        linha(todos ? "Todos os LEDs LIGADOS (a apaga)" : "LEDs apagados");
      } else if (c === "d") {
        linha("=== Diagnostico dos LEDs (pull-up) ===");
        linha("pino  leitura");
        for (const p of PINOS) linha(`D${p}    conduz (caminho ate o GND ok)`);
      } else if (c >= "1" && c <= "6") {
        linha(`LED do pino D${PINOS[Number(c) - 1]} ligado (aperte outro numero para trocar, 'a' apaga)`);
      } else if (c === "u") {
        linha("=== Diagnostico do HC-SR04 ===");
        linha("D9:  1023");
        linha("D10: 14");
        linha("ECHO esta no D10, TRIG no D9 (ligacao do codigo).");
      } else if (c === "b") {
        linha("TESTE buzzer: 3 bips...");
        await espera(1200);
        linha("TESTE buzzer: fim");
      } else if (c === "r") leitura();
      else if (c === "h") ajuda();
    });
    return true;
  };
  return { parar: () => clearInterval(id), enviar };
}

export function iniciarMock(tipo, linha, aoMudarCenario) {
  return tipo === "teste" ? teste(linha) : medidor(linha, aoMudarCenario);
}
