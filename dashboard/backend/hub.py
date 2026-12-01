"""Estado compartilhado do backend: conexão com o Uno, histórico de linhas,
cenário, alertas e a lista de navegadores conectados por WebSocket.

Mensagens no WebSocket (JSON), iguais às do antigo bridge em Node:
  backend → navegador  {tipo: "linha", texto, hora}
                       {tipo: "conexao", estado: "procurando"|"conectado"|"desconectado", porta, mock}
                       {tipo: "cenario", id, titulo, passo, total, estado: "tocando"|"fim"|"automatico"|"indisponivel", nota}
                       {tipo: "alertas", destinatarios, dispararSimulados, simulado, ultimoEnvio, ...}
                       {tipo: "alertas-erro", texto}   (só para quem pediu)
  navegador → backend  {tipo: "comando", texto}
                       {tipo: "cenario", acao: "tocar", id} | {tipo: "cenario", acao: "parar"}
                       {tipo: "alertas", acao: "adicionar"|"remover", email} | {acao: "simulados", valor} | {acao: "teste"}
Os cenários tocam no mock do medidor (linhas injetadas) e também no Arduino de
verdade, onde a placa segue o cenário pelas linhas S (cenario_real.py) e as
leituras ficam marcadas como simuladas para os alertas. Só o MOCK=teste
responde "indisponivel".
"""

import asyncio
import json
import time
from collections import deque

from .alertas import Alertas
from .cenarios import achar_cenario
from .config import BAUD, HISTORICO, PORTA_FIXA
from .protocolo import ler_dados


def log(*a):
    print(f"[backend {time.strftime('%H:%M:%S')}]", *a, flush=True)


class Hub:
    def __init__(self, mock: str):
        self.mock = mock  # "", "1" ou "teste"
        self.clientes: set[asyncio.Queue] = set()
        self.historico: deque = deque(maxlen=HISTORICO)
        self.conexao = {"tipo": "conexao", "estado": "procurando", "porta": None, "mock": mock or None}
        self.cenario = {"tipo": "cenario", "id": None, "estado": "indisponivel" if mock == "teste" else "automatico"}
        self.ultima_leitura = None
        self.loop: asyncio.AbstractEventLoop | None = None
        self.placa = None  # MockMedidor, MockTeste ou LeitorSerial
        self.alertas: Alertas | None = None
        self.tocador = None  # TocadorReal, só com o Arduino de verdade

    # ---------- transmissão ----------

    def transmitir(self, msg: dict):
        dados = json.dumps(msg, ensure_ascii=False)
        for fila in list(self.clientes):
            if fila.qsize() < 500:  # navegador travado não segura o resto
                fila.put_nowait(dados)

    def mudar_conexao(self, estado: str, porta):
        if estado == self.conexao["estado"] and porta == self.conexao["porta"]:
            return
        if estado != "conectado" and self.tocador:
            self.tocador.parar(avisar_placa=False)  # a placa volta sozinha aos sensores
        self.conexao = {**self.conexao, "estado": estado, "porta": porta}
        self.transmitir(self.conexao)

    def ao_receber_linha(self, texto: str):
        msg = {"tipo": "linha", "texto": texto.rstrip("\r"), "hora": int(time.time() * 1000)}
        leitura = ler_dados(msg["texto"])
        if leitura and self.tocador and self.tocador.segurar_linhas:
            return  # passo do cenário em que a linha "se perde" no caminho
        if leitura:
            self.ultima_leitura = leitura
            self.alertas.ao_ler(leitura, simulado=bool(self.tocador and self.tocador.simulando))
        self.historico.append(msg)
        self.transmitir(msg)

    def mudar_cenario(self, estado: dict):
        self.cenario = {"tipo": "cenario", **estado}
        self.transmitir(self.cenario)

    # ---------- início ----------

    def iniciar(self):
        self.loop = asyncio.get_running_loop()
        self.alertas = Alertas(simulado=bool(self.mock), ao_mudar=self.transmitir, log=log)
        if self.mock:
            from .mock import MockMedidor, MockTeste

            tipo = "teste_hardware" if self.mock == "teste" else "medidor_enchentes"
            log(f"modo mock ({self.mock}): sem Arduino, simulando o {tipo}")
            self.placa = MockTeste(self.ao_receber_linha) if self.mock == "teste" else MockMedidor(self.ao_receber_linha, self.mudar_cenario)
            self.placa.iniciar()
            self.mudar_conexao("conectado", "mock")
        else:
            from .cenario_real import TocadorReal
            from .serial_io import LeitorSerial

            # a serial roda numa thread: tudo volta para o loop do asyncio
            chamar = self.loop.call_soon_threadsafe
            self.placa = LeitorSerial(
                PORTA_FIXA,
                BAUD,
                ao_linha=lambda t: chamar(self.ao_receber_linha, t),
                ao_estado=lambda e, p: chamar(self.mudar_conexao, e, p),
                log=log,
            )
            self.placa.iniciar()
            self.tocador = TocadorReal(self.enviar_para_placa, self.mudar_cenario, log)

    def parar(self):
        if self.placa:
            self.placa.parar()

    # ---------- pedidos ----------

    def enviar_para_placa(self, texto: str) -> bool:
        if self.mock:
            return self.placa.enviar(texto)
        if self.conexao["estado"] != "conectado":
            return False
        return self.placa.enviar(texto)

    def pedido_cenario(self, msg: dict) -> dict | None:
        """Toca ou para um cenário. Devolve a recusa (para quem pediu) ou None."""
        if self.mock == "teste":
            motivo = "o backend está simulando o teste_hardware (MOCK=teste)"
            return {"tipo": "cenario", "id": None, "estado": "indisponivel", "motivo": motivo}
        if msg.get("acao") == "parar":
            if self.tocador:
                self.tocador.parar()
            else:
                self.placa.parar_cenario()
            return None
        c = achar_cenario(str(msg.get("id")))
        if not c:
            log("cenário desconhecido:", json.dumps(msg.get("id")))
            return None
        if self.tocador:
            if self.conexao["estado"] != "conectado":
                return {"tipo": "cenario", "id": None, "estado": "automatico", "motivo": "o Arduino não está conectado"}
            log(f'cenário "{c.titulo}" ({c.id}) na maquete')
            self.tocador.tocar(c)
        else:
            log(f'cenário "{c.titulo}" ({c.id})')
            self.placa.tocar_cenario(c)
        return None
