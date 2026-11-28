"""Trechos do README do repositório e do bloco CONFIGURACAO do sketch, para o
agente explicar o projeto com o texto que a equipe escreveu. Só lê estes três
arquivos fixos; nada vem do pedido do usuário."""

import re

from ..config import DASHBOARD, RAIZ

ARQUIVOS = {
    "readme": RAIZ / "README.md",
    "sketch": RAIZ / "medidor_enchentes" / "medidor_enchentes.ino",
    "painel": DASHBOARD / "README.md",
}
TOPICOS = ["geral", "formula", "faixas", "pinagem", "configuracao", "serial", "calibracao", "painel"]
LIMITE = 7000


def _ler(arq) -> str:
    try:
        return arq.read_text("utf-8")
    except OSError:
        return ""


def secao(md: str, titulo: str) -> str:
    """Seção de markdown que começa no título (## ou ###) e vai até o próximo título do mesmo nível."""
    linhas = md.split("\n")
    i = next((k for k, l in enumerate(linhas) if re.match(r"^#{2,3} ", l) and re.sub(r"^#+ ", "", l).strip().lower() == titulo.lower()), -1)
    if i < 0:
        return ""
    nivel = len(re.match(r"^#+", linhas[i]).group(0))
    fim = re.compile(rf"^#{{1,{nivel}}} ")
    j = i + 1
    while j < len(linhas) and not fim.match(linhas[j]):
        j += 1
    return "\n".join(linhas[i:j]).strip()


def bloco_configuracao(ino: str) -> str:
    """Bloco CONFIGURACAO do sketch (do primeiro "CONFIGURACAO" até "Fim da configuracao")."""
    a = ino.find("CONFIGURACAO")
    b = ino.find("Fim da configuracao")
    return ino[ino.rfind("\n", 0, a) : b].strip() if a >= 0 and b > a else ""


def trecho_do_projeto(topico: str) -> dict:
    readme, ino, painel = (_ler(ARQUIVOS[k]) for k in ("readme", "sketch", "painel"))
    # a abertura do README tem a logo e os badges em HTML: só o texto interessa
    intro = re.sub(r"\n{3,}", "\n\n", re.sub(r"<[^>]+>", "", re.split(r"\n## ", readme)[0])).strip()
    if topico in ("formula", "faixas"):
        partes = [secao(readme, "O que é")]
    elif topico == "pinagem":
        partes = [secao(readme, "Ligações")]
    elif topico == "configuracao":
        partes = [secao(readme, "Configuração"), "Bloco CONFIGURACAO do medidor_enchentes.ino:\n" + bloco_configuracao(ino)]
    elif topico == "calibracao":
        partes = [secao(readme, "Calibrando o sensor de chuva")]
    elif topico == "serial":
        partes = [secao(readme, "Saída serial")]
    elif topico == "painel":
        partes = [re.split(r"\n## ", painel)[0].strip(), secao(painel, "Aba Simulação"), secao(painel, "Aba Esquema")]
    else:
        partes = [intro, secao(readme, "Equipe"), secao(readme, "Estado do projeto")]
    texto = "\n\n".join(p for p in partes if p)[:LIMITE]
    fonte = "README.md e medidor_enchentes.ino" if topico == "configuracao" else "dashboard/README.md" if topico == "painel" else "README.md"
    return {"topico": topico, "fonte": fonte, "texto": texto}
