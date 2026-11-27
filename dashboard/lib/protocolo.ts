// Formato da linha serial do medidor_enchentes.ino (9600 baud, 1 linha/s):
//   DADOS;nivel_cm;nivel_pct;volume_l;chuva_pct;indice;faixa
// O mesmo parser serve para a fonte simulada (fase 1) e para o bridge (fase 2).

export type Faixa = 1 | 2 | 3 | 4 | 5 | 6;

export interface Leitura {
  nivelCm: number;
  nivelPct: number;
  volumeL: number;
  chuvaPct: number;
  indice: number;
  faixa: Faixa;
}

const NUMERO = /^-?\d+(\.\d+)?$/;

/**
 * Devolve a leitura ou null para linhas que não são dados (boot, cabeçalho,
 * lixo). Com MOSTRAR_BRUTO o Arduino põe texto depois da faixa: só os 7
 * primeiros campos contam.
 */
export function parseLinha(linha: string): Leitura | null {
  const partes = linha.trim().split(";");
  if (partes.length < 7 || partes[0] !== "DADOS") return null;
  // a faixa pode vir colada no texto extra ("6  chuva forte ...")
  const campos = partes.slice(1, 7).map((c, i) => (i === 5 ? c.trim().split(/\s+/)[0] : c.trim()));
  if (!campos.every((c) => NUMERO.test(c))) return null;
  const [nivelCm, nivelPct, volumeL, chuvaPct, indice, faixa] = campos.map(Number);
  if (faixa < 1 || faixa > 6 || !Number.isInteger(faixa)) return null;
  return { nivelCm, nivelPct, volumeL, chuvaPct, indice, faixa: faixa as Faixa };
}

export function formatarLinha(l: Leitura): string {
  return [
    "DADOS",
    l.nivelCm.toFixed(1),
    l.nivelPct,
    l.volumeL.toFixed(2),
    l.chuvaPct,
    l.indice,
    l.faixa,
  ].join(";");
}
