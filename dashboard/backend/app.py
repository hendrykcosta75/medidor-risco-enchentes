"""Backend do painel (FastAPI): WebSocket do Arduino em ws://127.0.0.1:8787 e as
rotas /api/* que o Next.js repassa (next.config.ts, rewrites).

  /           WebSocket: linhas do Uno, estado, cenários e alertas (hub.py)
  /api/cenarios       cenários da aba Simulação, com a prévia de cada um
  /api/ia             agente da aba IA, em stream (protocolo do AI SDK)
  /api/ia/status      provedor e modelo configurados (nunca a chave)
"""

import asyncio
import json
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse

from .cenarios import CENARIOS, para_o_painel
from .hub import Hub, log

hub = Hub(os.environ.get("MOCK", "").strip())


@asynccontextmanager
async def vida(_app: FastAPI):
    hub.iniciar()
    yield
    hub.parar()


app = FastAPI(title="Medidor de Enchente", lifespan=vida, docs_url=None, redoc_url=None, openapi_url=None)


@app.websocket("/")
async def websocket(ws: WebSocket):
    await ws.accept()
    fila: asyncio.Queue = asyncio.Queue()
    # ao conectar: estado, cenário, alertas e as últimas linhas
    for m in (hub.conexao, hub.cenario, hub.alertas.estado(), *hub.historico):
        fila.put_nowait(json.dumps(m, ensure_ascii=False))
    hub.clientes.add(fila)

    async def mandar():
        while True:
            await ws.send_text(await fila.get())

    envio = asyncio.create_task(mandar())
    try:
        while True:
            try:
                msg = json.loads(await ws.receive_text())
            except ValueError:
                continue
            if not isinstance(msg, dict):
                continue
            tipo = msg.get("tipo")
            if tipo == "cenario":
                recusa = hub.pedido_cenario(msg)
                if recusa:
                    fila.put_nowait(json.dumps(recusa, ensure_ascii=False))
            elif tipo == "alertas":
                try:
                    erro = await hub.alertas.comando(msg, hub.ultima_leitura)
                except OSError as e:
                    erro = f"Não consegui salvar data/emails.json: {e}"
                if erro:
                    fila.put_nowait(json.dumps({"tipo": "alertas-erro", "texto": erro}, ensure_ascii=False))
            elif tipo == "comando" and isinstance(msg.get("texto"), str):
                texto = msg["texto"][:64]
                if not hub.enviar_para_placa(texto):
                    log("comando ignorado, sem placa:", json.dumps(texto))
    except WebSocketDisconnect:
        pass
    finally:
        hub.clientes.discard(fila)
        envio.cancel()


@app.get("/api/cenarios")
def cenarios():
    return [para_o_painel(c) for c in CENARIOS]


@app.get("/api/ia/status")
def ia_status():
    from .ia.modelo import config_ia

    c = config_ia()
    return {"provedor": c.provedor, "modelo": c.modelo, "variavel": c.variavel, "configurado": c.configurado}


@app.post("/api/ia")
async def ia(req: Request):
    from .ia.agente import responder

    try:
        corpo = await req.json()
    except ValueError:
        return JSONResponse({"erro": "pedido inválido"}, status_code=400)
    return responder(hub, corpo if isinstance(corpo, dict) else {})
