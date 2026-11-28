"""Leitor da porta serial do Uno para o bridge (bridge/index.mjs).

O bridge roda este script como processo filho e conversa com ele por texto:

  stdout  cada linha recebida do Uno, sem o fim de linha, e linhas de controle
          que começam com "#":
            #estado procurando
            #estado conectado /dev/cu.usbmodem101
            #estado desconectado /dev/cu.usbmodem101
            #log <mensagem para o terminal do bridge>
  stdin   um comando por linha, em JSON (ex.: "a" ou "1"), escrito na porta
          sem o fim de linha, como no Monitor Serial.

Ele existe porque o serialport do Node entrega as linhas atrasadas e
amontoadas no macOS (intervalos de 8 s ou mais); o pyserial lê no ritmo do Uno.
Se perder a porta, tenta de novo a cada 2 s. Termina quando o stdin fecha
(o bridge saiu).

  python3 bridge/serial_helper.py [--porta /dev/cu.usbmodem101] [--baud 9600]
"""

import argparse
import json
import re
import sys
import threading
import time

try:
    import serial
    from serial.tools import list_ports
except ImportError:
    print("#erro pyserial", flush=True)
    sys.exit(3)

TENTAR_DE_NOVO_S = 2
# placas comuns: Arduino oficial, clones com CH340, FTDI, CP210x
FABRICANTES = {0x2341, 0x2A03, 0x1A86, 0x0403, 0x10C4}
NOME_PROVAVEL = re.compile(r"usbmodem|usbserial|wchusbserial|ttyACM|ttyUSB|^COM\d+", re.I)

sys.stdout.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)
saida = threading.Lock()


def emitir(texto):
    with saida:
        sys.stdout.write(texto + "\n")
        sys.stdout.flush()


def achar_porta(fixa):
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


porta_aberta = None  # serial.Serial atual, ou None
trava_porta = threading.Lock()


def ler_comandos():
    """stdin → porta. Quando o stdin fecha, o bridge saiu: encerra tudo."""
    for linha in sys.stdin:
        linha = linha.strip()
        if not linha:
            continue
        try:
            texto = json.loads(linha)
        except ValueError:
            texto = linha
        with trava_porta:
            p = porta_aberta
        if p is None:
            emitir("#log comando ignorado, sem placa: " + json.dumps(texto))
            continue
        try:
            p.write(str(texto).encode("utf-8"))
        except (serial.SerialException, OSError) as e:
            emitir(f"#log não consegui enviar o comando: {e}")
    sys.exit(0)  # só encerra esta thread; o principal vê stdin_fechado


def principal():
    global porta_aberta
    args = argparse.ArgumentParser()
    args.add_argument("--porta", default=None)
    args.add_argument("--baud", type=int, default=9600)
    a = args.parse_args()

    leitor = threading.Thread(target=ler_comandos, daemon=True)
    leitor.start()

    avisou_procura = False
    while leitor.is_alive():
        caminho = achar_porta(a.porta)
        if not caminho:
            if not avisou_procura:
                emitir("#estado procurando")
                avisou_procura = True
            time.sleep(TENTAR_DE_NOVO_S)
            continue
        avisou_procura = False

        try:
            p = serial.Serial(caminho, a.baud, timeout=0.2)
        except (serial.SerialException, OSError) as e:
            emitir(f"#log não abriu {caminho}: {e}")
            if re.search(r"busy|access|denied|permission|ocupad", str(e), re.I):
                emitir("#log outro programa está usando a porta (Monitor Serial da IDE, outro bridge?). Feche e eu tento de novo.")
            emitir(f"#estado desconectado {caminho}")
            time.sleep(TENTAR_DE_NOVO_S)
            continue

        with trava_porta:
            porta_aberta = p
        emitir(f"#estado conectado {caminho}")
        resto = b""
        try:
            while leitor.is_alive():
                bloco = p.read(p.in_waiting or 1)
                if not bloco:
                    continue
                resto += bloco
                *linhas, resto = resto.split(b"\n")
                for l in linhas:
                    emitir(l.rstrip(b"\r").decode("utf-8", errors="replace"))
        except (serial.SerialException, OSError) as e:
            emitir(f"#log porta {caminho} fechou (cabo solto?): {e}")
        finally:
            with trava_porta:
                porta_aberta = None
            try:
                p.close()
            except Exception:
                pass
        if leitor.is_alive():
            emitir(f"#estado desconectado {caminho}")
            time.sleep(TENTAR_DE_NOVO_S)


if __name__ == "__main__":
    try:
        principal()
    except KeyboardInterrupt:
        pass
