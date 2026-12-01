"""Cenários da aba Simulação tocados na maquete de verdade.

Com o Arduino real, o backend não injeta linhas: a cada segundo ele manda à
placa uma linha S com o nível e a chuva do passo (o medidor_enchentes.ino
troca os sensores por esses valores e acende LEDs, pisca e buzzer como faria
de verdade). As linhas DADOS que voltam são as da placa.

  S<nivel_pct>,<chuva_pct>   o passo do cenário, já depois do filtro
  S*,<chuva_pct>             HC-SR04 sem eco: a placa congela o nível
  S-                         volta aos sensores (no fim, ao parar ou ao sair)

Nos passos em que a linha "se perde" (cenário sem eco), o backend descarta
as linhas DADOS que chegam, como se não tivessem chegado ao notebook. No fim
o último passo fica repetindo (a placa voltaria sozinha aos sensores depois
de 3 s sem S) até alguém voltar ao automático.
"""

import asyncio
import time

from .cenarios import rodar_cenario

PASSO_S = 1.0


def linha_s(passo: dict) -> str | None:
    l = passo["leitura"]
    if l is None:
        return None
    if passo["semEco"]:
        return f"S*,{l['chuvaPct']}\n"
    return f"S{l['nivelPct']},{l['chuvaPct']}\n"


class TocadorReal:
    def __init__(self, enviar, ao_mudar_cenario, log):
        self.enviar = enviar  # escreve na serial; devolve False sem placa
        self.ao_mudar_cenario = ao_mudar_cenario
        self.log = log
        self.cenario = None  # {"id", "titulo", "passos", "i"}
        self.segurar_linhas = False
        self._simulado_ate = 0.0
        self._tarefa: asyncio.Task | None = None

    @property
    def simulando(self) -> bool:
        """As leituras de agora vêm do cenário (e mais 2 s depois de parar,
        para a última linha simulada que ainda estava a caminho)."""
        return self.cenario is not None or time.time() < self._simulado_ate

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

    def tocar(self, c):
        self._cancelar()
        self.cenario = {"id": c.id, "titulo": c.titulo, "passos": rodar_cenario(c), "i": 0}
        self._avisar()
        self._tarefa = asyncio.create_task(self._rodar())

    def parar(self, avisar_placa: bool = True):
        estava = self.cenario is not None
        self._cancelar()
        self.cenario = None
        self.segurar_linhas = False
        if estava:
            self._simulado_ate = time.time() + 2
            if avisar_placa:
                self.enviar("S-\n")
            self._avisar()

    def _cancelar(self):
        if self._tarefa:
            self._tarefa.cancel()
            self._tarefa = None

    async def _rodar(self):
        c = self.cenario
        passos = c["passos"]
        ultimo = None
        try:
            for i, p in enumerate(passos):
                s = linha_s(p)
                if s:
                    self.enviar(s)
                    if not p["perdida"]:
                        ultimo = s
                self.segurar_linhas = p["perdida"]
                c["i"] = i + 1
                self._avisar()
                await asyncio.sleep(PASSO_S)
            self.segurar_linhas = False
            # fim: segura o último estado na maquete até voltar ao automático
            while True:
                if ultimo:
                    self.enviar(ultimo)
                await asyncio.sleep(PASSO_S)
        except asyncio.CancelledError:
            pass
