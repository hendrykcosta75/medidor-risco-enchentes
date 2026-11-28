"""Blocos de interface que o agente põe na conversa (ferramenta mostrar_bloco).

O modelo só escolhe o tipo e os dados; quem desenha é a aba
(components/ia/Blocos.tsx), no estilo do painel. ESQUEMA vai para o provedor
(JSON Schema simples, sem $ref, que DeepSeek e OpenRouter aceitam) e validar()
confere o que voltou com pydantic.
"""

from typing import Annotated, Literal, Optional, Union

from pydantic import BaseModel, Field, TypeAdapter

Faixa = Annotated[int, Field(ge=1, le=6)]
Curto = lambda n: Annotated[str, Field(max_length=n)]  # noqa: E731


class ItemMetrica(BaseModel):
    rotulo: Curto(40)
    valor: Curto(24)
    unidade: Optional[Curto(10)] = None
    faixa: Optional[Faixa] = None


class Metricas(BaseModel):
    tipo: Literal["metricas"]
    titulo: Optional[Curto(60)] = None
    itens: Annotated[list[ItemMetrica], Field(min_length=1, max_length=6)]


class Faixas(BaseModel):
    tipo: Literal["faixas"]
    destacar: Optional[Faixa] = None
    indice: Optional[Annotated[float, Field(ge=0, le=100)]] = None


class GraficoB(BaseModel):
    tipo: Literal["grafico"]
    titulo: Optional[Curto(60)] = None
    serie: Literal["indice", "nivel", "chuva"]
    segundos: Annotated[int, Field(ge=10, le=60)] = 60


class Passos(BaseModel):
    tipo: Literal["passos"]
    titulo: Optional[Curto(60)] = None
    passos: Annotated[list[Curto(200)], Field(min_length=1, max_length=8)]


class Aviso(BaseModel):
    tipo: Literal["aviso"]
    tom: Literal["info", "ok", "alerta", "erro"]
    titulo: Curto(60)
    texto: Curto(400)


class Tabela(BaseModel):
    tipo: Literal["tabela"]
    titulo: Optional[Curto(60)] = None
    colunas: Annotated[list[Curto(30)], Field(min_length=2, max_length=5)]
    linhas: Annotated[list[list[Curto(60)]], Field(min_length=1, max_length=12)]


class Acao(BaseModel):
    rotulo: Curto(40)
    pergunta: Curto(160)


class Acoes(BaseModel):
    tipo: Literal["acoes"]
    acoes: Annotated[list[Acao], Field(min_length=1, max_length=4)]


Bloco = Annotated[Union[Metricas, Faixas, GraficoB, Passos, Aviso, Tabela, Acoes], Field(discriminator="tipo")]
_validador = TypeAdapter(Bloco)


def validar(dados) -> dict:
    """Bloco validado, sem os campos vazios (como o zod devolvia)."""
    return _validador.validate_python(dados).model_dump(exclude_none=True)


def _s(n, desc=None):
    d = {"type": "string", "maxLength": n}
    if desc:
        d["description"] = desc
    return d


_faixa = {"type": "integer", "minimum": 1, "maximum": 6}


def _obj(tipo, props, obrig=()):
    return {
        "type": "object",
        "properties": {"tipo": {"type": "string", "enum": [tipo]}, **props},
        "required": ["tipo", *obrig],
        "additionalProperties": False,
    }


ESQUEMA_BLOCO = {
    "anyOf": [
        _obj("metricas", {
            "titulo": _s(60),
            "itens": {"type": "array", "minItems": 1, "maxItems": 6, "items": {
                "type": "object",
                "properties": {
                    "rotulo": _s(40),
                    "valor": _s(24, "o número ou texto curto, já formatado"),
                    "unidade": _s(10),
                    "faixa": {**_faixa, "description": "pinta o valor com a cor dessa faixa de risco"},
                },
                "required": ["rotulo", "valor"],
                "additionalProperties": False,
            }},
        }, ["itens"]),
        _obj("faixas", {
            "destacar": {**_faixa, "description": "faixa a destacar (por exemplo, a atual)"},
            "indice": {"type": "number", "minimum": 0, "maximum": 100, "description": "marca este índice na régua"},
        }),
        _obj("grafico", {
            "titulo": _s(60),
            "serie": {"type": "string", "enum": ["indice", "nivel", "chuva"], "description": "o que desenhar ao longo do tempo"},
            "segundos": {"type": "integer", "minimum": 10, "maximum": 60, "default": 60},
        }, ["serie"]),
        _obj("passos", {"titulo": _s(60), "passos": {"type": "array", "minItems": 1, "maxItems": 8, "items": _s(200)}}, ["passos"]),
        _obj("aviso", {"tom": {"type": "string", "enum": ["info", "ok", "alerta", "erro"]}, "titulo": _s(60), "texto": _s(400)},
             ["tom", "titulo", "texto"]),
        _obj("tabela", {
            "titulo": _s(60),
            "colunas": {"type": "array", "minItems": 2, "maxItems": 5, "items": _s(30)},
            "linhas": {"type": "array", "minItems": 1, "maxItems": 12, "items": {"type": "array", "items": _s(60)}},
        }, ["colunas", "linhas"]),
        _obj("acoes", {"acoes": {"type": "array", "minItems": 1, "maxItems": 4, "items": {
            "type": "object",
            "properties": {"rotulo": _s(40), "pergunta": _s(160, "o que é enviado ao clicar")},
            "required": ["rotulo", "pergunta"],
            "additionalProperties": False,
        }}}, ["acoes"]),
    ]
}
