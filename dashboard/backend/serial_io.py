"""Leitura e escrita na porta serial do Uno com pyserial, numa thread.

Troca o serialport do Node, que entregava as linhas atrasadas e amontoadas no
macOS (buracos de 8 a 30 s). Procura o Uno sozinho (ou usa PORTA=...), avisa
cada linha e cada mudança de estado pelos callbacks e, se perder a porta,
tenta de novo a cada 2 s.
"""

import re
import sys
import threading
import time

import serial
from serial.tools import list_ports

from .config import TENTAR_DE_NOVO_S

# placas comuns: Arduino oficial, clones com CH340, FTDI, CP210x
FABRICANTES = {0x2341, 0x2A03, 0x1A86, 0x0403, 0x10C4}
NOME_PROVAVEL = re.compile(r"usbmodem|usbserial|wchusbserial|ttyACM|ttyUSB|^COM\d+", re.I)


def achar_porta(fixa: str | None) -> str | None:
    if fixa:
        return fixa
    portas = list(list_ports.comports())
    placa = next((p for p in portas if p.vid in FABRICANTES), None) or next(
        (p for p in portas if NOME_PROVAVEL.search(p.device)), None
    )
    if not placa:
        return None
    # no macOS o /dev/tty.* espera o sinal de portadora; o /dev/cu.* não
    return placa.device.replace("/dev/tty.", "/dev/cu.") if sys.platform == "darwin" else placa.device


class LeitorSerial:
    """ao_linha(texto), ao_estado(estado, porta) e log(msg) são chamados da
    thread da serial; quem usa repassa para o loop do asyncio."""

    def __init__(self, porta_fixa, baud, ao_linha, ao_estado, log):
        self.porta_fixa = porta_fixa
        self.baud = baud
        self.ao_linha = ao_linha
        self.ao_estado = ao_estado
        self.log = log
        self._porta = None
        self._trava = threading.Lock()
        self._parar = threading.Event()
        self._thread = threading.Thread(target=self._rodar, name="serial", daemon=True)

    def iniciar(self):
        self._thread.start()

    def parar(self):
        self._parar.set()

    def enviar(self, texto: str) -> bool:
        """Escreve o comando como no Monitor Serial (sem fim de linha)."""
        with self._trava:
            p = self._porta
        if p is None:
            return False
        try:
            p.write(texto.encode("utf-8"))
            return True
        except (serial.SerialException, OSError) as e:
            self.log(f"não consegui enviar o comando: {e}")
            return False

    def _rodar(self):
        avisou_procura = False
        while not self._parar.is_set():
            caminho = achar_porta(self.porta_fixa)
            if not caminho:
                if not avisou_procura:
                    self.log("nenhum Arduino encontrado; procurando a cada 2 s (PORTA=... força uma porta)")
                    self.ao_estado("procurando", None)
                    avisou_procura = True
                self._parar.wait(TENTAR_DE_NOVO_S)
                continue
            avisou_procura = False

            try:
                p = serial.Serial(caminho, self.baud, timeout=0.2)
            except (serial.SerialException, OSError) as e:
                self.log(f"não abriu {caminho}: {e}")
                if re.search(r"busy|access|denied|permission", str(e), re.I):
                    self.log("outro programa está usando a porta (Monitor Serial da IDE, outro backend?). Feche e eu tento de novo.")
                self.ao_estado("desconectado", caminho)
                self._parar.wait(TENTAR_DE_NOVO_S)
                continue

            with self._trava:
                self._porta = p
            self.log(f"conectado em {caminho} a {self.baud} baud (o Uno reinicia ao abrir a porta)")
            self.ao_estado("conectado", caminho)
            resto = b""
            try:
                while not self._parar.is_set():
                    bloco = p.read(p.in_waiting or 1)
                    if not bloco:
                        continue
                    resto += bloco
                    *linhas, resto = resto.split(b"\n")
                    for linha in linhas:
                        self.ao_linha(linha.rstrip(b"\r").decode("utf-8", errors="replace"))
            except (serial.SerialException, OSError) as e:
                self.log(f"porta {caminho} fechou (cabo solto?): {e}")
            finally:
                with self._trava:
                    self._porta = None
                try:
                    p.close()
                except Exception:
                    pass
            if not self._parar.is_set():
                self.ao_estado("desconectado", caminho)
                time.sleep(TENTAR_DE_NOVO_S)
