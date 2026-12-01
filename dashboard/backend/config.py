"""Caminhos e variáveis de ambiente do backend.

As variáveis vêm do ambiente e de dashboard/.env.local e dashboard/.env (o
mesmo par que o Next.js lê; o que já estiver no ambiente vale mais). As chaves
de IA só são lidas em ia/modelo.py e nunca vão para logs nem respostas.
"""

import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND = Path(__file__).resolve().parent
DASHBOARD = BACKEND.parent
RAIZ = DASHBOARD.parent
DADOS = DASHBOARD / "data"

load_dotenv(DASHBOARD / ".env.local", override=False)
load_dotenv(DASHBOARD / ".env", override=False)


def env(nome: str, padrao: str = "") -> str:
    return (os.environ.get(nome) or padrao).strip()


BAUD = int(env("BAUD", "9600"))
PORTA_BACKEND = int(env("WS_PORTA", "8787"))
# 127.0.0.1 no notebook; no Docker o compose usa 0.0.0.0 para o painel alcançar o backend pela rede
HOST_BACKEND = env("BACKEND_HOST", "127.0.0.1")
PORTA_FIXA = env("PORTA") or None
TENTAR_DE_NOVO_S = 2
HISTORICO = 60  # linhas reenviadas a quem acabou de conectar
