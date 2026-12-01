# Backend Python (FastAPI + pyserial). Contexto: raiz do repositório, porque a
# aba IA lê o README.md e o medidor_enchentes.ino.
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app/dashboard

COPY dashboard/backend/requirements.txt /tmp/requirements.txt
RUN grep -v '^pytest' /tmp/requirements.txt > /tmp/req-prod.txt \
 && pip install -r /tmp/req-prod.txt \
 && rm /tmp/requirements.txt /tmp/req-prod.txt

# usuário sem root, no grupo dialout para abrir a porta serial no Linux
RUN useradd --create-home --groups dialout medidor \
 && mkdir -p data && chown medidor:medidor data

COPY README.md /app/README.md
COPY medidor_enchentes /app/medidor_enchentes
COPY dashboard/README.md ./README.md
COPY dashboard/backend ./backend

ENV BACKEND_HOST=0.0.0.0 \
    WS_PORTA=8787

USER medidor
EXPOSE 8787

HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8787/api/cenarios', timeout=2)"

CMD ["python", "-m", "backend"]
