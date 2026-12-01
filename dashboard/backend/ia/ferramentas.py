"""Ferramentas do agente da aba IA.

Leem o estado do próprio backend (as mesmas linhas que o painel recebe) ou o
repositório; a única que muda algo é tocar_cenario, e só no modo mock. Nenhuma
abre a porta serial, grava o Uno, mexe em arquivos ou roda comandos. As saídas
têm o mesmo formato de antes, porque a aba desenha cada uma num cartão
(components/ia/Ferramentas.tsx).
"""

import time

from ..cenarios import CENARIOS, achar_cenario, faixas_do_cenario, rodar_cenario
from ..config import PORTA_BACKEND
from ..firmware import FIRMWARE
from ..protocolo import FAIXAS, ler_dados, nome_chuva, parcela_chuva
from .blocos import ESQUEMA_BLOCO, validar
from .projeto import TOPICOS, trecho_do_projeto

LIMITE_SEM_DADOS_S = 5
URL = f"ws://127.0.0.1:{PORTA_BACKEND}"


def _agora_ms():
    return time.time() * 1000


def _leituras(hub):
    return [(l, m["hora"]) for m in hub.historico if (l := ler_dados(m["texto"]))]


def _descrever(l):
    chuva = parcela_chuva(l["chuvaPct"])
    return {
        "nivel_cm": l["nivelCm"],
        "nivel_pct": l["nivelPct"],
        "volume_l": l["volumeL"],
        "chuva_pct": l["chuvaPct"],
        "chuva": nome_chuva(l["chuvaPct"]),
        "indice_pct": l["indice"],
        "conta": f"{l['nivelPct']} + {l['chuvaPct']} × 0,30 = {l['nivelPct'] + chuva} (limitado a 100: {l['indice']})",
        "pontos_do_nivel": l["nivelPct"],
        "pontos_da_chuva": chuva,
        "pesa_mais": "nível" if l["nivelPct"] >= chuva else "chuva",
        "faixa": l["faixa"],
        "situacao": FAIXAS[l["faixa"]]["nome"],
        "led": FAIXAS[l["faixa"]]["led"],
    }


def _origem(hub):
    c = hub.conexao
    if c.get("mock"):
        return f"bridge simulado (MOCK={c['mock']})"
    if c["estado"] == "conectado":
        return f"Arduino real em {c['porta']}"
    if c["estado"] == "procurando":
        return "bridge ligado, sem Arduino"
    return f"Arduino desconectado de {c.get('porta') or '?'}"


# ---------- execução ----------


def ler_leitura_atual(hub, _):
    ls = _leituras(hub)
    if not ls:
        return {"origem": _origem(hub), "leitura": None, "aviso": "Nenhuma linha DADOS recebida ainda."}
    l, hora = ls[-1]
    idade = round((_agora_ms() - hora) / 1000)
    cen = hub.cenario
    return {
        "origem": _origem(hub),
        "ha_segundos": idade,
        "status": "sem dados (leitura velha)" if idade > LIMITE_SEM_DADOS_S else "ao vivo",
        "cenario": cen.get("titulo") if cen.get("estado") in ("tocando", "fim") else None,
        "leitura": _descrever(l),
    }


def historico_recente(hub, entrada):
    segundos = int(entrada.get("segundos") or 30)
    segundos = max(5, min(60, segundos))
    agora = _agora_ms()
    ls = [(l, h) for l, h in _leituras(hub) if agora - h <= segundos * 1000 + 500]
    if not ls:
        return {"origem": _origem(hub), "leituras": [], "aviso": "Sem leituras nesse intervalo."}
    idx = [l["indice"] for l, _ in ls]
    faixas = []
    for l, _ in ls:
        if not faixas or faixas[-1] != l["faixa"]:
            faixas.append(l["faixa"])
    dn = ls[-1][0]["nivelCm"] - ls[0][0]["nivelCm"]
    return {
        "origem": _origem(hub),
        "resumo": {
            "leituras": len(ls),
            "indice_min": min(idx),
            "indice_max": max(idx),
            "faixas_percorridas": faixas,
            "nivel_variou_cm": round(dn, 1),
            "tendencia": "estável" if abs(dn) < 0.3 else "subindo" if dn > 0 else "descendo",
        },
        # amostra compacta, da mais antiga para a mais nova
        "leituras": [
            {"ha_s": round((agora - h) / 1000), "nivel_cm": l["nivelCm"], "chuva_pct": l["chuvaPct"], "indice": l["indice"], "faixa": l["faixa"]}
            for l, h in ls
        ],
    }


def verificar_saude(hub, _):
    ls = _leituras(hub)
    linhas = list(hub.historico)
    outras = [m for m in linhas if not m["texto"].startswith("DADOS;") and not m["texto"].startswith("Medidor de enchentes pronto")]
    idade = round((_agora_ms() - ls[-1][1]) / 1000) if ls else None
    estado = hub.conexao["estado"]
    problemas = []
    if estado == "procurando":
        problemas.append("O backend não encontrou o Arduino. Confiram o cabo USB.")
    elif estado == "desconectado":
        problemas.append("O Arduino desconectou. Confiram o cabo e se nenhum outro programa (Monitor Serial) está com a porta.")
    if not ls and len(outras) >= 3:
        problemas.append("Chegam linhas, mas nenhuma é DADOS: o Uno deve estar com o teste_hardware. Gravem o medidor_enchentes.")
    elif estado == "conectado" and not ls:
        problemas.append("Conectado, mas sem DADOS ainda: o sketch só manda depois do primeiro eco do HC-SR04 (ponham um obstáculo a 10–30 cm).")
    if idade is not None and idade > LIMITE_SEM_DADOS_S:
        problemas.append(f'A última leitura tem {idade} s; o painel mostra "sem dados".')
    return {
        "bridge": "respondendo",
        "url": URL,
        "origem": _origem(hub),
        "arduino_simulado": bool(hub.conexao.get("mock")),
        "linhas_dados_recentes": len(ls),
        "ultima_leitura_ha_s": idade,
        "outras_linhas": [m["texto"] for m in outras[-3:]],
        "cenario": hub.cenario.get("estado"),
        "tudo_ok": not problemas,
        "problemas": problemas,
    }


def listar_cenarios(hub, _):
    r = []
    for c in CENARIOS:
        passos = rodar_cenario(c)
        r.append({"id": c.id, "titulo": c.titulo, "resumo": c.resumo, "testa": list(c.testa), "duracao_s": len(passos),
                  "faixas": faixas_do_cenario(passos)})
    return r


def tocar_cenario(hub, entrada):
    id_ = str(entrada.get("id") or "")
    if id_ != "automatico" and not achar_cenario(id_):
        return {"ok": False, "motivo": f"Não conheço o cenário {id_!r}. Usem listar_cenarios."}
    recusa = hub.pedido_cenario({"tipo": "cenario", "acao": "parar"} if id_ == "automatico" else {"tipo": "cenario", "acao": "tocar", "id": id_})
    if recusa:
        return {"ok": False, "motivo": f"Não tocou: {recusa['motivo']}."}
    c = achar_cenario(id_)
    return {
        "ok": True,
        "estado": hub.cenario.get("estado"),
        "cenario": {"id": c.id, "titulo": c.titulo, "duracao_s": len(rodar_cenario(c))} if c else "rio automático",
        "maquete": hub.tocador is not None,
        "dica": ("A maquete segue o cenário: os LEDs e o buzzer reagem. " if hub.tocador else "") + "Acompanhem no Painel ou na aba Simulação.",
        "fim": None if id_ == "automatico" else "No fim, o último estado fica parado (o rio automático não volta sozinho); para voltar, toque o id 'automatico'.",
    }


def explicar_projeto(hub, entrada):
    topico = entrada.get("topico") if entrada.get("topico") in TOPICOS else "geral"
    return {
        **trecho_do_projeto(topico),
        "constantes": {
            "peso_chuva": FIRMWARE.peso_chuva,
            "chuva_minima_pct": FIRMWARE.chuva_minima_pct,
            "limiares": list(FIRMWARE.limiares),
            "histerese": FIRMWARE.histerese,
            "altura_maxima_cm": FIRMWARE.altura_maxima_cm,
        },
    }


def mostrar_bloco(hub, entrada):
    bloco = validar(entrada.get("bloco"))
    if bloco["tipo"] != "grafico":
        return bloco
    # o gráfico usa as leituras de verdade, nunca números do modelo
    agora = _agora_ms()
    campo = {"nivel": "nivelCm", "chuva": "chuvaPct"}.get(bloco["serie"], "indice")
    pontos = [
        {"haS": round((agora - h) / 1000), "valor": l[campo], "faixa": l["faixa"]}
        for l, h in _leituras(hub)
        if agora - h <= bloco["segundos"] * 1000 + 500
    ]
    return {**bloco, "pontos": pontos, "unidade": "cm" if bloco["serie"] == "nivel" else "%"}


EXECUTAR = {
    "ler_leitura_atual": ler_leitura_atual,
    "historico_recente": historico_recente,
    "verificar_saude": verificar_saude,
    "listar_cenarios": listar_cenarios,
    "tocar_cenario": tocar_cenario,
    "explicar_projeto": explicar_projeto,
    "mostrar_bloco": mostrar_bloco,
}

_vazio = {"type": "object", "properties": {}, "additionalProperties": False}


def _f(nome, descricao, parametros=_vazio):
    return {"type": "function", "function": {"name": nome, "description": descricao, "parameters": parametros}}


FERRAMENTAS = [
    _f("ler_leitura_atual",
       "Lê a leitura mais recente do medidor (nível do rio, chuva, índice de risco e faixa/LED), de onde ela vem e há quantos segundos chegou. Use para perguntas sobre o risco ou o estado agora."),
    _f("historico_recente",
       "Leituras dos últimos segundos (até 60, uma por segundo), com resumo: mínimo e máximo do índice, faixas por onde passou e tendência do nível.",
       {"type": "object", "properties": {"segundos": {"type": "integer", "minimum": 5, "maximum": 60, "default": 30,
                                                      "description": "quantos segundos para trás"}}, "additionalProperties": False}),
    _f("verificar_saude",
       "Confere a saúde do sistema: se o backend responde, se o Arduino está conectado (ou simulado), se as linhas DADOS estão chegando, há quanto tempo, e se chegam linhas de outro sketch. Devolve problemas e o que fazer."),
    _f("listar_cenarios", "Lista os cenários prontos da aba Simulação (id, o que fazem, duração e as faixas por onde passam)."),
    _f("tocar_cenario",
       "Toca um cenário, um passo por segundo. Com o Arduino real, a maquete segue o cenário (a placa troca os sensores pelos valores do cenário e os LEDs e o buzzer reagem); no backend simulado, as linhas do cenário substituem o rio automático. Use id 'automatico' para voltar aos sensores (ou ao rio automático).",
       {"type": "object", "properties": {"id": {"type": "string", "enum": ["automatico", *[c.id for c in CENARIOS]],
                                                "description": "id do cenário, ou 'automatico'"}},
        "required": ["id"], "additionalProperties": False}),
    _f("explicar_projeto",
       "Traz o texto do README e do sketch sobre um tópico do projeto, para explicar com as palavras da equipe: geral (o que é, equipe, estado), formula, faixas, pinagem, configuracao (variáveis do .ino), serial (formato DADOS), calibracao (sensor de chuva) ou painel (dashboard).",
       {"type": "object", "properties": {"topico": {"type": "string", "enum": TOPICOS}}, "required": ["topico"], "additionalProperties": False}),
    _f("mostrar_bloco",
       "Mostra um bloco de interface na conversa, desenhado pelo painel: metricas (até 6 números com rótulo), faixas (a régua das 6 faixas, com a atual destacada), grafico (índice, nível ou chuva dos últimos segundos, com dados reais), passos (lista numerada), aviso (caixa de info/ok/alerta/erro), tabela (pequena) ou acoes (botões com perguntas de continuação). Use quando um bloco explicar melhor que texto; não repita no texto o que o bloco já mostra.",
       {"type": "object", "properties": {"bloco": ESQUEMA_BLOCO}, "required": ["bloco"], "additionalProperties": False}),
]
