// Linhas de teste que o medidor_enchentes.ino e o teste_hardware.ino mandam
// pela serial (9600 baud) e os comandos que os dois aceitam. A aba de testes
// conversa com o Uno só por aqui.

export const COMANDOS = {
  segurarLed: (i: number) => String(i + 1), // 1..6
  sequencia: "l",
  alternarTodos: "a",
  diagnosticoLeds: "d",
  buzzer: "b",
  leitura: "r",
  diagnosticoUltrassom: "u",
  ajuda: "h",
} as const;

export const PINOS_LED = [7, 6, 5, 4, 3, 2] as const;

export type EventoHardware =
  | { tipo: "leitura"; distanciaCm: number | null; chuvaAdc: number }
  | { tipo: "led"; indice: number | null } // um LED aceso (null = todos apagados)
  | { tipo: "todos"; acesos: boolean }
  | { tipo: "sequencia"; ativa: boolean }
  | { tipo: "diag-led"; indice: number; ok: boolean }
  | { tipo: "diag-ultrassom-pino"; pino: 9 | 10; valor: number }
  | { tipo: "diag-ultrassom-conclusao"; texto: string; ok: boolean }
  | { tipo: "buzzer"; tocando: boolean };

const indiceDoPino = (pino: number) => PINOS_LED.indexOf(pino as (typeof PINOS_LED)[number]);

/** Traduz uma linha do sketch num evento; linhas que não interessam viram null. */
export function parseLinhaHardware(linha: string): EventoHardware | null {
  const l = linha.trim();
  let m: RegExpMatchArray | null;

  if ((m = l.match(/^dist=(SEM ECO|(\d+(?:\.\d+)?)cm)\s+chuva_adc=(\d+)/))) {
    return { tipo: "leitura", distanciaCm: m[2] ? Number(m[2]) : null, chuvaAdc: Number(m[3]) };
  }
  if ((m = l.match(/^LED (?:do|no) pino D(\d+)/))) {
    const i = indiceDoPino(Number(m[1]));
    return i >= 0 ? { tipo: "led", indice: i } : null;
  }
  if (l.startsWith("TESTE LEDs: um por um")) return { tipo: "sequencia", ativa: true };
  if (l.startsWith("TESTE LEDs: todos juntos")) return { tipo: "todos", acesos: true };
  if (l.startsWith("TESTE LEDs: fim")) return { tipo: "sequencia", ativa: false };
  if (l.startsWith("Todos os LEDs LIGADOS")) return { tipo: "todos", acesos: true };
  if (l.startsWith("LEDs apagados")) return { tipo: "todos", acesos: false };
  if ((m = l.match(/^D(\d+)\s+(conduz|SEM CAMINHO)/))) {
    const i = indiceDoPino(Number(m[1]));
    return i >= 0 ? { tipo: "diag-led", indice: i, ok: m[2] === "conduz" } : null;
  }
  if ((m = l.match(/^D(9|10):\s+(\d+)/))) {
    return { tipo: "diag-ultrassom-pino", pino: Number(m[1]) as 9 | 10, valor: Number(m[2]) };
  }
  if (/^(ECHO esta|Os dois pinos|Nenhum pino)/.test(l)) {
    return { tipo: "diag-ultrassom-conclusao", texto: l, ok: l.startsWith("ECHO esta no D10") };
  }
  if (l.startsWith("TESTE buzzer: 3 bips")) return { tipo: "buzzer", tocando: true };
  if (l.startsWith("TESTE buzzer: fim")) return { tipo: "buzzer", tocando: false };
  return null;
}
