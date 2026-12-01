"""Arduino de mentira (--mock ou MOCK=1, e MOCK=teste).

Escreve as mesmas linhas que os sketches escrevem na serial, então o painel não
sabe a diferença. Serve para apresentar ou desenvolver sem a placa.

O rio automático do medidor passa pelo mesmo firmware.py dos cenários, então
segue o .ino à risca (inclusive a chuva abaixo de 10% contando como zero).
"""

import asyncio
import math
import random

from .cenarios import rodar_cenario
from .firmware import Firmware

PINOS = [7, 6, 5, 4, 3, 2]


class MockMedidor:
    """medidor_enchentes.ino: uma linha DADOS por segundo, rio sobe e desce.
    tocar_cenario() troca o rio automático por um cenário e, no fim, segura o
    último estado até parar_cenario()."""

    def __init__(self, linha, ao_mudar_cenario):
        self.linha = linha
        self.ao_mudar_cenario = ao_mudar_cenario
        self.cenario = None  # {"id", "titulo", "passos", "i"}
        self._fw = Firmware()
        self._tarefa = None
        # o medidor_enchentes também responde aos comandos da aba Saúde
        self._comandos = MockTeste(linha, so_comandos=True)

    def iniciar(self):
        self._tarefa = asyncio.create_task(self._rodar())
        self._comandos.iniciar()

    def parar(self):
        if self._tarefa:
            self._tarefa.cancel()
        self._comandos.parar()

    def enviar(self, texto: str) -> bool:
        return self._comandos.enviar(texto)

    def _estado(self):
        c = self.cenario
        if not c:
            return {"id": None, "estado": "automatico"}
        n = len(c["passos"])
        i = min(c["i"], n)
        return {
            "id": c["id"],
            "titulo": c["titulo"],
            "passo": i,
            "total": n,
            "estado": "fim" if c["i"] >= n else "tocando",
            "nota": c["passos"][i - 1]["nota"] if i > 0 else None,
        }

    def _avisar(self):
        self.ao_mudar_cenario(self._estado())

    def tocar_cenario(self, c):
        passos = rodar_cenario(c)
        # o último segundo que chega de verdade é o que fica repetindo no fim
        ultimo = next((p for p in reversed(passos) if p["linha"]), None)
        if not passos[-1]["linha"] and ultimo:
            passos[-1] = ultimo
        self.cenario = {"id": c.id, "titulo": c.titulo, "passos": passos, "i": 0}
        self._avisar()

    def parar_cenario(self):
        self.cenario = None
        self._avisar()

    async def _rodar(self):
        await asyncio.sleep(1.5)
        self.linha("Medidor de enchentes pronto.")
        self.linha("DADOS;nivel_cm;nivel_pct;volume_l;chuva_pct;indice;faixa")
        t = 0
        rajada = 0.0
        while True:
            await asyncio.sleep(1)
            c = self.cenario
            if c:
                passos = c["passos"]
                # no fim, repete o último segundo como o Uno faria com o rio parado
                p = passos[min(c["i"], len(passos) - 1)]
                if p["linha"]:
                    self.linha(p["linha"])
                if c["i"] < len(passos):
                    c["i"] += 1
                    self._avisar()
                continue
            t += 1
            if random.random() < 0.04:
                rajada = 50 + random.random() * 50
            rajada = max(0.0, rajada - 2)
            chuva = max(0.0, min(100.0, rajada + 10 * math.sin(t / 17)))
            nivel = max(0.0, min(20.0, 10 + 8.5 * math.sin(t / 40) + chuva / 30))
            r = self._fw.passo(nivel, chuva)
            if r:
                self.linha(r[0])
                # a mesma linha de sensores brutos que o .ino manda depois de cada DADOS
                adc = round(1023 - chuva * (1023 - 250) / 100)
                self.linha(f"dist={25 - nivel:.1f}cm  chuva_adc={adc}")


class MockTeste:
    """teste_hardware.ino: leitura a cada 1 s e resposta aos comandos."""

    def __init__(self, linha, so_comandos: bool = False):
        self.linha = linha
        self.so_comandos = so_comandos  # dentro do MockMedidor: sem leitura periódica nem abertura
        self.fila: asyncio.Queue = asyncio.Queue()
        self.t = 0
        self.todos = False
        self._tarefas = []

    def iniciar(self):
        self._tarefas = [asyncio.create_task(self._trabalhar())]
        if not self.so_comandos:
            self._tarefas.append(asyncio.create_task(self._relogio()))
            self.fila.put_nowait(self._abertura)

    def parar(self):
        for t in self._tarefas:
            t.cancel()

    async def _trabalhar(self):
        while True:
            tarefa = await self.fila.get()
            await tarefa()

    async def _relogio(self):
        while True:
            await asyncio.sleep(1)
            self.fila.put_nowait(self._leitura)

    async def _abertura(self):
        await asyncio.sleep(1.5)
        self.linha("=== Teste de hardware - Medidor de Enchentes ===")
        await self._testar_leds()
        await self._ajuda()

    async def _testar_leds(self):
        self.linha("TESTE LEDs: um por um, D7 a D2...")
        for p in PINOS:
            self.linha(f"  LED no pino D{p}")
            await asyncio.sleep(1.2)
        self.linha("TESTE LEDs: todos juntos...")
        await asyncio.sleep(0.8)
        self.linha("TESTE LEDs: fim")

    async def _ajuda(self):
        self.linha("Comandos: l=teste LEDs  1-6=segura um LED  a=acende todos  d=diagnostico  u=ultrassonico  b=buzzer  r=leitura  h=ajuda")

    async def _leitura(self):
        self.t += 1
        dist = 14 + 2.5 * math.sin(self.t / 9) + (random.random() - 0.5) * 0.4
        adc = round(1015 + (random.random() - 0.5) * 8)
        self.linha(f"dist={dist:.1f}cm  chuva_adc={adc} (seco ~1023, molhado ~300, cabo solto = 0 ou valor fixo estranho)")

    def enviar(self, texto: str) -> bool:
        # como o Serial.read() do sketch: cada caractere é um comando ("aa" = dois)
        for c in texto.strip().lower():
            self.fila.put_nowait(lambda c=c: self._comando(c))
        return True

    async def _comando(self, c):
        if c == "l":
            await self._testar_leds()
        elif c == "a":
            self.todos = not self.todos
            self.linha("Todos os LEDs LIGADOS (a apaga)" if self.todos else "LEDs apagados")
        elif c == "d":
            self.linha("=== Diagnostico dos LEDs (pull-up) ===")
            self.linha("pino  leitura")
            for p in PINOS:
                self.linha(f"D{p}    conduz (caminho ate o GND ok)")
        elif "1" <= c <= "6":
            self.linha(f"LED do pino D{PINOS[int(c) - 1]} ligado (aperte outro numero para trocar, 'a' apaga)")
        elif c == "u":
            self.linha("=== Diagnostico do HC-SR04 ===")
            self.linha("D9:  1023")
            self.linha("D10: 14")
            self.linha("ECHO esta no D10, TRIG no D9 (ligacao do codigo).")
        elif c == "b":
            self.linha("TESTE buzzer: 3 bips...")
            await asyncio.sleep(1.2)
            self.linha("TESTE buzzer: fim")
        elif c == "r":
            await self._leitura()
        elif c == "h":
            await self._ajuda()
