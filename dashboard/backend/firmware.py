"""O loop() do medidor_enchentes.ino em Python, para o mock e os cenários.

Recebe o que os sensores "veem" a cada segundo e devolve a mesma linha DADOS
que o Uno mandaria, com o mesmo filtro, arredondamento, corte da chuva e
histerese. Valores iguais ao bloco CONFIGURACAO do sketch.
"""

import math
from dataclasses import dataclass


@dataclass(frozen=True)
class ConfigFirmware:
    distancia_sensor_fundo_cm: float = 25
    altura_maxima_cm: float = 20
    comprimento_cm: float = 30
    largura_cm: float = 20
    peso_chuva: float = 0.3
    chuva_minima_pct: int = 10
    limiares: tuple = (0, 20, 40, 60, 75, 90)
    histerese: int = 3
    alfa: float = 0.4


FIRMWARE = ConfigFirmware()


def limitar(v, a, b):
    return min(b, max(a, v))


def trunc(x: float) -> int:
    """(int) do C: corta em direção ao zero."""
    return math.trunc(x)


def arredondar_js(x: float) -> int:
    """Math.round do JavaScript (meio para cima), usado na chuva bruta."""
    return math.floor(x + 0.5)


def fixo(x: float, casas: int) -> str:
    """Serial.print(x, casas) do Arduino: arredonda meio para longe do zero."""
    fator = 10**casas
    v = math.floor(abs(x) * fator + 0.5) / fator
    return f"{-v if x < 0 else v:.{casas}f}"


def calcular_indice(nivel_pct: int, chuva_pct: float, cfg: ConfigFirmware = FIRMWARE) -> tuple[int, int]:
    """Índice do sketch e a chuva que entra nele (abaixo do mínimo conta como 0)."""
    chuva = limitar(arredondar_js(chuva_pct), 0, 100)
    if chuva < cfg.chuva_minima_pct:
        chuva = 0
    indice = limitar(trunc(nivel_pct + chuva * cfg.peso_chuva + 0.5), 0, 100)
    return indice, chuva


def proxima_faixa(indice: int, atual: int, cfg: ConfigFirmware = FIRMWARE) -> int:
    """Faixa (0..5) com histerese: sobe no limiar, só desce 3 pontos abaixo dele."""
    faixa = atual
    while faixa < len(cfg.limiares) - 1 and indice >= cfg.limiares[faixa + 1]:
        faixa += 1
    while faixa > 0 and indice < cfg.limiares[faixa] - cfg.histerese:
        faixa -= 1
    return faixa


@dataclass
class Firmware:
    """Um Uno recém-ligado. passo() roda um loop()."""

    cfg: ConfigFirmware = FIRMWARE
    nivel_filtrado: float = -1
    faixa_atual: int = 0

    def passo(self, nivel_cm, chuva_pct):
        """nivel_cm: altura real da água (None = o HC-SR04 não recebeu eco).
        chuva_pct: o que o sensor de chuva leria, 0..100, antes do corte.
        Devolve (linha, leitura) ou None enquanto não houve nenhum eco (o
        sketch só manda DADOS depois da primeira medição válida)."""
        c = self.cfg
        if nivel_cm is not None:
            distancia = c.distancia_sensor_fundo_cm - nivel_cm
            nivel = limitar(c.distancia_sensor_fundo_cm - distancia, 0, c.distancia_sensor_fundo_cm)
            self.nivel_filtrado = nivel if self.nivel_filtrado < 0 else c.alfa * nivel + (1 - c.alfa) * self.nivel_filtrado
        if self.nivel_filtrado < 0:
            return None

        nivel_pct = limitar(trunc(self.nivel_filtrado * 100 / c.altura_maxima_cm + 0.5), 0, 100)
        indice, chuva = calcular_indice(nivel_pct, chuva_pct or 0, c)
        self.faixa_atual = proxima_faixa(indice, self.faixa_atual, c)
        volume_l = c.comprimento_cm * c.largura_cm * self.nivel_filtrado / 1000

        leitura = {
            "nivelCm": float(fixo(self.nivel_filtrado, 1)),
            "nivelPct": nivel_pct,
            "volumeL": float(fixo(volume_l, 2)),
            "chuvaPct": chuva,
            "indice": indice,
            "faixa": self.faixa_atual + 1,
        }
        linha = f"DADOS;{fixo(self.nivel_filtrado, 1)};{nivel_pct};{fixo(volume_l, 2)};{chuva};{indice};{self.faixa_atual + 1}"
        return linha, leitura
