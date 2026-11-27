// O loop() do medidor_enchentes.ino em JavaScript, para o mock e os cenários
// da aba Simulação. Recebe o que os sensores "veem" a cada segundo e devolve a
// mesma linha DADOS que o Uno mandaria, com o mesmo filtro, arredondamento,
// corte da chuva e histerese. Valores iguais ao bloco CONFIGURACAO do sketch.

export const FIRMWARE = {
  distanciaSensorFundoCm: 25,
  alturaMaximaCm: 20,
  comprimentoCm: 30,
  larguraCm: 20,
  pesoChuva: 0.3,
  chuvaMinimaPct: 10,
  limiares: [0, 20, 40, 60, 75, 90],
  histerese: 3,
  alfa: 0.4,
};

const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * Um Uno recém-ligado. passo({ nivelCm, chuvaPct }) roda um loop():
 * - nivelCm: altura real da água; null = o HC-SR04 não recebeu eco
 * - chuvaPct: o que o sensor de chuva leria, 0..100, antes do corte mínimo
 * Devolve { linha, leitura } ou null enquanto não houve nenhum eco (o sketch
 * só manda DADOS depois da primeira medição válida).
 */
export function criarFirmware(cfg = FIRMWARE) {
  let nivelFiltrado = -1;
  let faixaAtual = 0;

  function calcularFaixa(indice) {
    let faixa = faixaAtual;
    while (faixa < cfg.limiares.length - 1 && indice >= cfg.limiares[faixa + 1]) faixa++;
    while (faixa > 0 && indice < cfg.limiares[faixa] - cfg.histerese) faixa--;
    return faixa;
  }

  return {
    passo({ nivelCm, chuvaPct }) {
      if (nivelCm !== null && nivelCm !== undefined) {
        // o sensor mede a distância até a água; o sketch converte de volta
        const distancia = cfg.distanciaSensorFundoCm - nivelCm;
        const nivel = limitar(cfg.distanciaSensorFundoCm - distancia, 0, cfg.distanciaSensorFundoCm);
        nivelFiltrado = nivelFiltrado < 0 ? nivel : cfg.alfa * nivel + (1 - cfg.alfa) * nivelFiltrado;
      }
      if (nivelFiltrado < 0) return null;

      const nivelPct = limitar(Math.trunc((nivelFiltrado * 100) / cfg.alturaMaximaCm + 0.5), 0, 100);
      let chuva = limitar(Math.round(chuvaPct ?? 0), 0, 100);
      if (chuva < cfg.chuvaMinimaPct) chuva = 0;
      const indice = limitar(Math.trunc(nivelPct + chuva * cfg.pesoChuva + 0.5), 0, 100);
      faixaAtual = calcularFaixa(indice);
      const volumeL = (cfg.comprimentoCm * cfg.larguraCm * nivelFiltrado) / 1000;

      const leitura = {
        nivelCm: Math.round(nivelFiltrado * 10) / 10,
        nivelPct,
        volumeL: Math.round(volumeL * 100) / 100,
        chuvaPct: chuva,
        indice,
        faixa: faixaAtual + 1,
      };
      const linha = `DADOS;${nivelFiltrado.toFixed(1)};${nivelPct};${volumeL.toFixed(2)};${chuva};${indice};${faixaAtual + 1}`;
      return { linha, leitura };
    },
  };
}
