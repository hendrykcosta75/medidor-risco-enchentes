"""Rota /api/ia: o agente da aba IA.

Recebe as mensagens do useChat (formato UIMessage do AI SDK), conversa com o
provedor pelo SDK `openai` (DeepSeek ou OpenRouter), roda as ferramentas aqui
mesmo e devolve a resposta em stream no protocolo de UI message stream do AI
SDK (SSE, header x-vercel-ai-ui-message-stream: v1). Assim a aba continua com
o useChat de sempre. "falso": true usa o modo de teste (ia/falso.py).
"""

import asyncio
import json
import uuid

from fastapi.responses import JSONResponse, StreamingResponse

from .falso import AJUDA, escolher, resumir
from .ferramentas import EXECUTAR, FERRAMENTAS
from .instrucoes import INSTRUCOES
from .modelo import config_ia, criar_cliente

MAX_MENSAGENS = 30
MAX_PASSOS = 6


def _sse(parte: dict) -> str:
    return f"data: {json.dumps(parte, ensure_ascii=False)}\n\n"


def _id(prefixo: str) -> str:
    return f"{prefixo}-{uuid.uuid4().hex[:16]}"


# ---------- UIMessage → mensagens do OpenAI ----------


def _nome_ferramenta(p: dict) -> str | None:
    t = p.get("type", "")
    if t == "dynamic-tool":
        return p.get("toolName")
    return t[5:] if t.startswith("tool-") else None


def para_openai(mensagens: list) -> list[dict]:
    """Cada passo de uma resposta vira uma mensagem do assistente (texto e
    chamadas) seguida das respostas das ferramentas."""
    saida = []
    for m in mensagens[-MAX_MENSAGENS:]:
        partes = m.get("parts") or []
        if m.get("role") == "user":
            texto = "".join(p.get("text", "") for p in partes if p.get("type") == "text").strip()
            if texto:
                saida.append({"role": "user", "content": texto})
            continue
        if m.get("role") != "assistant":
            continue
        passos, atual = [], []
        for p in partes:
            if p.get("type") == "step-start" and atual:
                passos.append(atual)
                atual = []
            atual.append(p)
        if atual:
            passos.append(atual)
        for passo in passos:
            texto = "".join(p.get("text", "") for p in passo if p.get("type") == "text").strip()
            chamadas, respostas = [], []
            for p in passo:
                nome = _nome_ferramenta(p)
                if not nome or p.get("state") not in ("output-available", "output-error"):
                    continue
                cid = p.get("toolCallId") or _id("chamada")
                chamadas.append({"id": cid, "type": "function", "function": {"name": nome, "arguments": json.dumps(p.get("input") or {}, ensure_ascii=False)}})
                saida_f = p.get("output") if p.get("state") == "output-available" else {"erro": p.get("errorText")}
                respostas.append({"role": "tool", "tool_call_id": cid, "content": json.dumps(saida_f, ensure_ascii=False)})
            if not texto and not chamadas:
                continue
            msg = {"role": "assistant", "content": texto or None}
            if chamadas:
                msg["tool_calls"] = chamadas
            saida.append(msg)
            saida.extend(respostas)
    return saida


# ---------- ferramentas ----------


async def _rodar_ferramenta(hub, nome: str, entrada: dict):
    """Devolve (ok, saída ou texto do erro)."""
    f = EXECUTAR.get(nome)
    if not f:
        return False, f"Ferramenta desconhecida: {nome}"
    try:
        return True, f(hub, entrada)
    except Exception as e:  # noqa: BLE001 - erro da ferramenta volta ao modelo, não derruba a conversa
        return False, f"{type(e).__name__}: {str(e)[:300]}"


async def _executar_e_emitir(hub, cid: str, nome: str, entrada: dict, mensagens: list):
    yield _sse({"type": "tool-input-available", "toolCallId": cid, "toolName": nome, "input": entrada})
    ok, saida = await _rodar_ferramenta(hub, nome, entrada)
    if ok:
        yield _sse({"type": "tool-output-available", "toolCallId": cid, "output": saida})
    else:
        yield _sse({"type": "tool-output-error", "toolCallId": cid, "errorText": saida})
    mensagens.append({"role": "tool", "tool_call_id": cid, "content": json.dumps(saida if ok else {"erro": saida}, ensure_ascii=False)})


# ---------- erros ----------


def mensagem_de_erro(e: Exception) -> str:
    import openai

    c = config_ia()
    if isinstance(e, openai.APIStatusError):
        s = e.status_code
        if s in (401, 403):
            return f"O provedor recusou a chave. Confiram {c.variavel} no dashboard/.env.local."
        if s == 402:
            return "O provedor diz que acabaram os créditos da conta."
        if s in (400, 404):
            return f'O provedor não aceitou o modelo "{c.modelo}". Confiram MODELO_IA no dashboard/.env.local.'
        if s == 429:
            return "Muitos pedidos seguidos no provedor. Esperem alguns segundos e tentem de novo."
        return f"O provedor respondeu com erro {s}. Tentem de novo."
    return "Não consegui falar com o provedor de IA (sem internet?). Tentem de novo."


# ---------- conversa ----------


async def _texto_em_pedacos(texto: str):
    tid = _id("texto")
    yield _sse({"type": "text-start", "id": tid})
    for i in range(0, len(texto), 18):
        yield _sse({"type": "text-delta", "id": tid, "delta": texto[i : i + 18]})
        await asyncio.sleep(0.02)
    yield _sse({"type": "text-end", "id": tid})


async def _conversa_falsa(hub, ui: list):
    ultima = next((m for m in reversed(ui) if m.get("role") == "user"), {})
    pergunta = "".join(p.get("text", "") for p in ultima.get("parts") or [] if p.get("type") == "text")
    yield _sse({"type": "start-step"})
    escolha = escolher(pergunta)
    if not escolha:
        async for s in _texto_em_pedacos(AJUDA):
            yield s
        yield _sse({"type": "finish-step"})
        return
    nome, entrada = escolha
    cid = _id("falso")
    yield _sse({"type": "tool-input-start", "toolCallId": cid, "toolName": nome})
    ok, saida = await _rodar_ferramenta(hub, nome, entrada)
    yield _sse({"type": "tool-input-available", "toolCallId": cid, "toolName": nome, "input": entrada})
    yield _sse({"type": "tool-output-available", "toolCallId": cid, "output": saida} if ok else
               {"type": "tool-output-error", "toolCallId": cid, "errorText": saida})
    yield _sse({"type": "finish-step"})
    yield _sse({"type": "start-step"})
    async for s in _texto_em_pedacos(resumir(nome, saida) if ok else f"A ferramenta falhou: {saida}"):
        yield s
    yield _sse({"type": "finish-step"})


async def _conversa(hub, ui: list):
    c = config_ia()
    cliente = criar_cliente()
    mensagens = [{"role": "system", "content": INSTRUCOES}, *para_openai(ui)]
    for _ in range(MAX_PASSOS):
        yield _sse({"type": "start-step"})
        fluxo = await cliente.chat.completions.create(model=c.modelo, messages=mensagens, tools=FERRAMENTAS, stream=True)
        tid, texto, raciocinio = None, "", ""
        chamadas: dict[int, dict] = {}
        async for pedaco in fluxo:
            if not pedaco.choices:
                continue
            d = pedaco.choices[0].delta
            raciocinio += getattr(d, "reasoning_content", None) or ""
            if d.content:
                if tid is None:
                    tid = _id("texto")
                    yield _sse({"type": "text-start", "id": tid})
                texto += d.content
                yield _sse({"type": "text-delta", "id": tid, "delta": d.content})
            for tc in d.tool_calls or []:
                ch = chamadas.setdefault(tc.index, {"id": None, "nome": "", "args": "", "iniciada": False})
                if tc.id:
                    ch["id"] = tc.id
                if tc.function and tc.function.name:
                    ch["nome"] += tc.function.name
                if not ch["iniciada"] and ch["nome"]:
                    ch["id"] = ch["id"] or _id("chamada")
                    ch["iniciada"] = True
                    yield _sse({"type": "tool-input-start", "toolCallId": ch["id"], "toolName": ch["nome"]})
                if tc.function and tc.function.arguments:
                    ch["args"] += tc.function.arguments
                    if ch["iniciada"]:
                        yield _sse({"type": "tool-input-delta", "toolCallId": ch["id"], "inputTextDelta": tc.function.arguments})
        if tid:
            yield _sse({"type": "text-end", "id": tid})

        lista = [chamadas[k] for k in sorted(chamadas) if chamadas[k]["iniciada"]]
        msg = {"role": "assistant", "content": texto or None}
        if raciocinio and c.provedor == "deepseek":
            msg["reasoning_content"] = raciocinio  # a DeepSeek pede de volta no meio de uma rodada de ferramentas
        if lista:
            msg["tool_calls"] = [{"id": ch["id"], "type": "function", "function": {"name": ch["nome"], "arguments": ch["args"] or "{}"}} for ch in lista]
        mensagens.append(msg)
        if not lista:
            yield _sse({"type": "finish-step"})
            return
        for ch in lista:
            try:
                entrada = json.loads(ch["args"] or "{}")
            except ValueError:
                entrada = {}
            if not isinstance(entrada, dict):
                entrada = {}
            async for s in _executar_e_emitir(hub, ch["id"], ch["nome"], entrada, mensagens):
                yield s
        yield _sse({"type": "finish-step"})


async def _stream(hub, ui: list, falso: bool):
    yield _sse({"type": "start", "messageId": _id("msg")})
    try:
        async for s in (_conversa_falsa(hub, ui) if falso else _conversa(hub, ui)):
            yield s
    except Exception as e:  # noqa: BLE001 - o erro vira aviso na aba, nunca a chave nem o traceback
        yield _sse({"type": "error", "errorText": mensagem_de_erro(e)})
    yield _sse({"type": "finish"})
    yield "data: [DONE]\n\n"


def responder(hub, corpo: dict):
    falso = corpo.get("falso") is True
    c = config_ia()
    if not falso and not c.configurado:
        return JSONResponse({"erro": "sem-chave", "provedor": c.provedor, "variavel": c.variavel}, status_code=503)
    ui = corpo.get("messages") if isinstance(corpo.get("messages"), list) else []
    return StreamingResponse(
        _stream(hub, ui, falso),
        media_type="text/event-stream",
        headers={"x-vercel-ai-ui-message-stream": "v1", "cache-control": "no-cache", "x-accel-buffering": "no"},
    )
