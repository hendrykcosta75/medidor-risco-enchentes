"""Modo de teste da aba IA, sem chave: escolhe a ferramenta pelas palavras da
pergunta, chama de verdade e depois resume o que ela devolveu. Não entende
nada; serve só para ver o fluxo (streaming, ferramentas, erros)."""

import re

CAB = "**Modo de teste** (respostas simuladas, sem modelo de verdade).\n\n"
AJUDA = ("**Modo de teste** (respostas simuladas). Experimentem: *qual o risco agora?*, *o Arduino está ok?*, "
         "*simula uma enchente* ou *como funciona o índice?*")


def escolher(pergunta: str):
    q = pergunta.lower()
    tem = lambda padrao: re.search(padrao, q)  # noqa: E731
    if tem(r"volta|autom[aá]tic|para o cen|parar"):
        return "tocar_cenario", {"id": "automatico"}
    if tem(r"enchente|transbord") and tem(r"simul|toca|roda"):
        return "tocar_cenario", {"id": "enchente"}
    if tem(r"cen[aá]rio|simul"):
        return "listar_cenarios", {}
    if tem(r"sa[uú]de|arduino|bridge|backend|conect|ok\b|funcionando"):
        return "verificar_saude", {}
    if tem(r"hist[oó]ric|[uú]ltimos|tend[eê]ncia|subindo|descendo"):
        return "historico_recente", {"segundos": 30}
    if tem(r"pino|liga[cç]|pinagem"):
        return "explicar_projeto", {"topico": "pinagem"}
    if tem(r"[ií]ndice|f[oó]rmula|calcul|faixa|como funciona"):
        return "explicar_projeto", {"topico": "formula"}
    if tem(r"risco|agora|n[ií]vel|chuva|leitura"):
        return "ler_leitura_atual", {}
    if tem(r"projeto|equipe|o que [eé]"):
        return "explicar_projeto", {"topico": "geral"}
    return None


def resumir(nome: str, s) -> str:
    if nome == "ler_leitura_atual":
        if not s.get("leitura"):
            return CAB + f"Não há leitura agora: {s.get('aviso', 'sem dados')}."
        l = s["leitura"]
        return (CAB + f"Índice de **{l['indice_pct']}%**, faixa {l['faixa']} (**{l['situacao']}**, LED {l['led']}).\n\n"
                f"- Nível: {l['nivel_cm']} cm ({l['nivel_pct']}%)\n- Chuva: {l['chuva']} ({l['chuva_pct']}%)\n- Conta: {l['conta']}\n\n"
                f"Fonte: {s['origem']}, há {s['ha_segundos']} s.")
    if nome == "historico_recente":
        if not s.get("resumo"):
            return CAB + "Sem leituras nesse intervalo."
        r = s["resumo"]
        return (CAB + f"Nos últimos {r['leituras']} s o índice foi de {r['indice_min']}% a {r['indice_max']}%, passando pelas faixas "
                f"{' → '.join(map(str, r['faixas_percorridas']))}. O nível está {r['tendencia']}.")
    if nome == "verificar_saude":
        if s["tudo_ok"]:
            return CAB + f"Tudo certo: {s['origem']}, última leitura há {s['ultima_leitura_ha_s']} s."
        return CAB + "Encontrei problemas:\n\n" + "\n".join(f"- {p}" for p in s["problemas"])
    if nome == "listar_cenarios":
        return CAB + "Cenários prontos:\n\n" + "\n".join(
            f"- **{c['titulo']}** ({c['duracao_s']} s, faixas {' → '.join(map(str, c['faixas']))})" for c in s)
    if nome == "tocar_cenario":
        if not s["ok"]:
            return CAB + f"Não deu para tocar: {s['motivo']}"
        if isinstance(s["cenario"], str):
            return CAB + "Voltei ao rio automático do backend simulado."
        return CAB + f"Tocando **{s['cenario']['titulo']}** ({s['cenario']['duracao_s']} s). {s['dica']}"
    if nome == "explicar_projeto":
        return CAB + f'Trecho de {s["fonte"]} sobre "{s["topico"]}":\n\n' + "\n".join(str(s["texto"]).split("\n")[:14])
    return CAB + "A ferramenta respondeu."
