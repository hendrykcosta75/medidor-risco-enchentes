"""A conta do firmware.py tem de ser a mesma do medidor_enchentes.ino."""

from backend.cenarios import CENARIOS, faixas_do_cenario, rodar_cenario
from backend.firmware import Firmware, calcular_indice, proxima_faixa
from backend.protocolo import ler_dados


def test_indice_soma_nivel_e_30_por_cento_da_chuva():
    assert calcular_indice(50, 40) == (62, 40)  # 50 + 40 × 0,3 = 62
    assert calcular_indice(45, 15) == (50, 15)  # 45 + 4,5 = 49,5 → 50 (meio para cima, como o (int)(x + 0.5))


def test_indice_limitado_a_100():
    assert calcular_indice(100, 92) == (100, 92)
    assert calcular_indice(90, 100)[0] == 100


def test_chuva_abaixo_de_10_conta_como_zero():
    assert calcular_indice(30, 9.4) == (30, 0)
    assert calcular_indice(30, 9.6) == (33, 10)  # arredonda para 10 e passa a contar
    assert calcular_indice(30, 0) == (30, 0)


def test_faixa_sobe_no_limiar():
    assert proxima_faixa(19, 0) == 0
    assert proxima_faixa(20, 0) == 1
    assert proxima_faixa(95, 0) == 5  # pula direto para a faixa 6


def test_histerese_de_3_na_descida():
    f = proxima_faixa(40, 1)  # entra na faixa 3 (índice 2)
    assert f == 2
    assert proxima_faixa(38, f) == 2  # 38 e 37 ainda seguram a faixa 3
    assert proxima_faixa(37, f) == 2
    assert proxima_faixa(36, f) == 1  # abaixo de 40 − 3 desce


def test_sem_eco_nao_manda_dados_ate_a_primeira_medicao():
    fw = Firmware()
    assert fw.passo(None, 50) is None
    linha, leitura = fw.passo(10, 0)
    assert linha == "DADOS;10.0;50;6.00;0;50;3"
    assert leitura == {"nivelCm": 10.0, "nivelPct": 50, "volumeL": 6.0, "chuvaPct": 0, "indice": 50, "faixa": 3}
    # depois do primeiro eco, sem eco o nível fica congelado
    assert fw.passo(None, 0)[1]["nivelCm"] == 10.0


def test_filtro_do_ultrassom():
    fw = Firmware()
    fw.passo(10, 0)
    assert fw.passo(20, 0)[1]["nivelCm"] == 14.0  # 0,4 × 20 + 0,6 × 10


def test_linha_volta_pelo_parser():
    linha, leitura = Firmware().passo(12.34, 55)
    assert ler_dados(linha) == leitura


def test_cenarios_passam_pelas_faixas_que_prometem():
    faixas = {c.id: faixas_do_cenario(rodar_cenario(c)) for c in CENARIOS}
    assert faixas["seco"] == [1]
    assert faixas["enchente"][-1] == 6
    assert faixas["escoamento"][0] == 6 and faixas["escoamento"][-1] == 1
    assert 3 in faixas["fronteira"] and faixas["fronteira"][0] == 2


def test_cenario_sem_eco_perde_linhas():
    passos = rodar_cenario(next(c for c in CENARIOS if c.id == "sem-eco"))
    assert sum(1 for p in passos if p["perdida"]) == 8
    assert all(p["linha"] is None for p in passos if p["perdida"])


def test_linhas_s_dos_cenarios_para_a_maquete():
    from backend.cenario_real import linha_s

    passos = rodar_cenario(next(c for c in CENARIOS if c.id == "enchente"))
    l = passos[-1]["leitura"]
    assert linha_s(passos[-1]) == f"S{l['nivelPct']},{l['chuvaPct']}\n"
    sem_eco = rodar_cenario(next(c for c in CENARIOS if c.id == "sem-eco"))
    linhas = [linha_s(p) for p in sem_eco]
    assert linhas[10].startswith("S*,")  # HC-SR04 sem eco: a placa congela o nível
    assert all(0 <= int(x[1:].split(",")[0]) <= 100 for x in linhas if not x.startswith("S*"))
