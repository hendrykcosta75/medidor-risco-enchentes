"""Formato da linha DADOS e os nomes das faixas (os mesmos de lib/faixas.ts)."""

FAIXAS = {
    1: {"nome": "Normal", "led": "verde"},
    2: {"nome": "Normal, subindo", "led": "verde"},
    3: {"nome": "Atenção", "led": "amarelo"},
    4: {"nome": "Alerta", "led": "laranja"},
    5: {"nome": "Perigo", "led": "vermelho"},
    6: {"nome": "Transbordo", "led": "vermelho piscando"},
}
PESO_CHUVA = 0.3


def nome_chuva(pct: float) -> str:
    if pct <= 0:
        return "Sem chuva"
    if pct < 35:
        return "Chuva fraca"
    if pct < 70:
        return "Chuva moderada"
    return "Chuva forte"


def parcela_chuva(chuva_pct: float) -> int:
    """Pontos que a chuva soma ao índice (Math.round do painel)."""
    import math

    return math.floor(chuva_pct * PESO_CHUVA + 0.5)


def ler_dados(texto: str):
    """DADOS;nivel_cm;nivel_pct;volume_l;chuva_pct;indice;faixa → dict, ou None."""
    p = texto.strip().split(";")
    if p[0] != "DADOS" or len(p) < 7:
        return None
    try:
        nums = [float(c.strip().split()[0]) for c in p[1:7]]
    except (ValueError, IndexError):
        return None
    nivel_cm, nivel_pct, volume_l, chuva_pct, indice, faixa = nums
    if not 1 <= faixa <= 6:
        return None
    return {
        "nivelCm": nivel_cm,
        "nivelPct": int(nivel_pct),
        "volumeL": volume_l,
        "chuvaPct": int(chuva_pct),
        "indice": int(indice),
        "faixa": int(faixa),
    }
