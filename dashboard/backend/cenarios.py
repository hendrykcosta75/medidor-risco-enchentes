"""Cenários prontos da aba Simulação.

Cada um descreve, segundo a segundo, o que os sensores veem (altura real da
água e chuva bruta); o firmware.py transforma isso nas linhas DADOS que o Uno
mandaria. O backend simulado toca essas linhas no lugar do rio automático, a
aba Simulação desenha a prévia de cada cartão com rodar_cenario() (pela rota
/api/cenarios) e o agente da IA lista e toca os mesmos cenários.

Passo: {"nivelCm", "chuvaPct", "perdida"?, "nota"?}. nivelCm None = HC-SR04 sem
eco; perdida = a linha não chega ao notebook.
"""

import math
from dataclasses import dataclass
from typing import Callable

from .firmware import Firmware


def onda(t):
    """Ondulação pequena da água, sempre igual (os cenários são reprodutíveis)."""
    return 0.12 * math.sin(t * 1.7) + 0.06 * math.sin(t * 3.1 + 1)


def rampa(a, b, k):
    return a + (b - a) * min(1, max(0, k))


def suave(k):
    x = min(1, max(0, k))
    return x * x * (3 - 2 * x)


def passo(nivel, chuva, nota=None, perdida=False):
    return {"nivelCm": nivel, "chuvaPct": chuva, "nota": nota, "perdida": perdida}


def _seco():
    return [passo(3 + onda(t), 4 + 4 * math.sin(t) if 10 <= t < 20 else 0, "gotas soltas (< 10%)" if t == 10 else None) for t in range(30)]


def _chuva_fraca():
    return [
        passo(rampa(3, 7.2, suave(t / 49)) + onda(t), 0 if t < 5 else rampa(12, 30, (t - 5) / 40), "começa a chuva" if t == 5 else None)
        for t in range(50)
    ]


def _chuva_forte():
    r = []
    for t in range(50):
        chuva = 0
        if 8 <= t < 18:
            chuva = rampa(15, 95, (t - 8) / 9)
        elif 18 <= t < 34:
            chuva = 95 - 3 * abs(math.sin(t))
        elif 34 <= t < 40:
            chuva = rampa(95, 0, (t - 34) / 5)
        r.append(passo(9.6 + onda(t) * 0.6, chuva, "chuva forte" if t == 8 else "a chuva para" if t == 34 else None))
    return r


def _enchente():
    return [
        passo(rampa(6, 20.8, (t / 32) ** 2) + onda(t), 20 if t < 3 else rampa(60, 92, t / 20), "transbordo" if t == 33 else None)
        for t in range(45)
    ]


def _escoamento():
    def chuva(t):
        if t < 6:
            return rampa(70, 30, t / 5)
        if t < 10:
            return rampa(30, 0, (t - 6) / 3)
        return 0

    return [
        passo(3 + 16 * math.exp(-t / 18) + onda(t), chuva(t), "fim da chuva" if t == 0 else "sem chuva" if t == 10 else None) for t in range(80)
    ]


def _fronteira():
    # índice alvo, mantido 5 s cada para o filtro do sensor assentar
    alvos = [36, 38, 39, 40, 39, 38, 37, 38, 40, 36, 38, 39, 40]
    return [passo(a * 20 / 100, 0, f"índice {a}" if s == 0 else None) for a in alvos for s in range(5)]


def _sem_eco():
    r = []
    for t in range(40):
        if t < 8:
            r.append(passo(6 + onda(t), 0))
        elif t < 20:
            r.append(passo(None, rampa(0, 45, (t - 8) / 8), "sem eco" if t == 8 else None))
        elif t < 28:
            r.append(passo(6.4, 45, "linhas perdidas" if t == 20 else None, perdida=True))
        else:
            r.append(passo(6.4 + onda(t), 45, "volta" if t == 28 else None))
    return r


@dataclass(frozen=True)
class Cenario:
    id: str
    titulo: str
    resumo: str
    testa: tuple
    passos: Callable[[], list]


CENARIOS = [
    Cenario("seco", "Seco e normal", "Rio baixo e parado, sem chuva. Algumas gotas soltas ficam abaixo de 10% e contam como zero.",
            ("faixa 1", "corte da chuva < 10%"), _seco),
    Cenario("chuva-fraca", "Chuva fraca subindo", "Começa a chover de leve e o rio sobe devagar: passa da faixa 1 para a 2 e chega na 3.",
            ("faixas 1 → 3", "chuva fraca"), _chuva_fraca),
    Cenario("chuva-forte", "Chuva forte, nível médio",
            "O rio fica na metade. Uma chuva forte soma até 30 pontos e empurra a faixa para cima sem o rio subir.",
            ("peso da chuva 0,30", "faixas 3 → 5 → 3"), _chuva_forte),
    Cenario("enchente", "Enchente rápida", "Tempestade e o rio sobe rápido até passar dos 20 cm: faixa 6, LED piscando e buzzer.",
            ("faixa 6", "alarme", "nível 100%"), _enchente),
    Cenario("escoamento", "Escoamento depois da chuva",
            "A chuva para e a água escoa. O índice cai de uma vez sem a chuva e a faixa desce passo a passo.",
            ("faixas 6 → 1", "histerese na descida"), _escoamento),
    Cenario("fronteira", "Fronteira entre faixas",
            "O índice fica rondando os 40 sem chuva. Sobe para a faixa 3 em 40 e só volta para a 2 abaixo de 37.",
            ("histerese de 3", "limiar 40"), _fronteira),
    Cenario("sem-eco", "Sensor sem eco e leitura perdida",
            "O HC-SR04 perde o eco e o nível fica congelado enquanto a chuva muda. Depois as linhas param de chegar por 8 s.",
            ("nível congelado", "aviso “sem dados”", "volta sozinho"), _sem_eco),
]


def rodar_cenario(c: Cenario) -> list[dict]:
    """Roda o cenário num Uno recém-ligado: um item por segundo, com
    {linha (None = não chega), leitura, nota, semEco, perdida}."""
    fw = Firmware()
    saida = []
    for p in c.passos():
        r = fw.passo(p["nivelCm"], p["chuvaPct"])
        saida.append({
            "linha": None if p["perdida"] or not r else r[0],
            "leitura": r[1] if r else None,
            "nota": p["nota"],
            "semEco": p["nivelCm"] is None,
            "perdida": p["perdida"],
        })
    return saida


def achar_cenario(id_: str):
    return next((c for c in CENARIOS if c.id == id_), None)


def faixas_do_cenario(passos: list[dict]) -> list[int]:
    faixas = []
    for p in passos:
        if p["leitura"] and (not faixas or faixas[-1] != p["leitura"]["faixa"]):
            faixas.append(p["leitura"]["faixa"])
    return faixas


def para_o_painel(c: Cenario) -> dict:
    """O que a aba Simulação precisa de um cenário: textos e a prévia."""
    return {"id": c.id, "titulo": c.titulo, "resumo": c.resumo, "testa": list(c.testa), "previa": rodar_cenario(c)}
