"""Provedor e modelo da aba IA, do .env.local (nunca do navegador):
  PROVEDOR_IA=openrouter | deepseek
  MODELO_IA=...            (opcional; padrão abaixo)
  OPENROUTER_API_KEY / DEEPSEEK_API_KEY
As chaves só são lidas aqui e nunca vão para logs nem respostas. Os dois
provedores falam a API do OpenAI, então o cliente é o SDK `openai`.
"""

from dataclasses import dataclass

from ..config import env

PADRAO = {
    "openrouter": {"modelo": "deepseek/deepseek-v4-flash", "variavel": "OPENROUTER_API_KEY", "url": "https://openrouter.ai/api/v1"},
    "deepseek": {"modelo": "deepseek-v4-flash", "variavel": "DEEPSEEK_API_KEY", "url": "https://api.deepseek.com"},
}


@dataclass(frozen=True)
class ConfigIA:
    provedor: str
    modelo: str
    variavel: str  # nome da variável da chave (o valor nunca sai do servidor)
    configurado: bool


def config_ia() -> ConfigIA:
    provedor = "deepseek" if env("PROVEDOR_IA", "openrouter").lower() == "deepseek" else "openrouter"
    p = PADRAO[provedor]
    return ConfigIA(provedor, env("MODELO_IA") or p["modelo"], p["variavel"], bool(env(p["variavel"])))


def criar_cliente():
    from openai import AsyncOpenAI

    c = config_ia()
    p = PADRAO[c.provedor]
    cabecalhos = {"X-Title": "Medidor de Enchente"} if c.provedor == "openrouter" else None
    return AsyncOpenAI(api_key=env(c.variavel), base_url=p["url"], default_headers=cabecalhos, timeout=60, max_retries=1)
