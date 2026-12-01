"""python -m backend [--mock | --mock teste]

  sem opções       procura o Uno na USB (PORTA=... força uma porta)
  --mock           sem Arduino: simula o medidor_enchentes (aba Simulação)
  --mock teste     sem Arduino: simula o teste_hardware (aba Saúde)
Também valem MOCK=1 e MOCK=teste no ambiente, WS_PORTA para trocar a 8787 e
BACKEND_HOST para escutar em outro endereço (o Docker usa 0.0.0.0).
"""

import argparse
import os
import sys

import uvicorn


def principal():
    a = argparse.ArgumentParser(prog="python -m backend")
    a.add_argument("--mock", nargs="?", const="1", default=None, choices=["1", "teste"])
    args = a.parse_args()
    if args.mock:
        os.environ["MOCK"] = args.mock
    from .config import HOST_BACKEND, PORTA_BACKEND

    try:
        uvicorn.run("backend.app:app", host=HOST_BACKEND, port=PORTA_BACKEND, log_level="warning", ws_ping_interval=None)
    except OSError as e:
        print(f"[backend] não consegui abrir a porta {PORTA_BACKEND}: {e} (outro backend rodando? WS_PORTA=8788 muda)", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    principal()
