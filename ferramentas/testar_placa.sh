#!/usr/bin/env bash
# =====================================================================
#  Testa se uma placa Arduino Uno (ou compatível) tem a USB confiável.
#  Medidor de Risco de Enchentes - IC/UFAL
#
#  O que o teste faz:
#    1. acha a porta da placa (16U2, CH340, FTDI ou CP210x);
#    2. grava um sketch de teste 3 vezes seguidas (testa a gravação);
#    3. deixa a serial ligada por alguns minutos a 115200 baud:
#       - a placa manda uma linha numerada a cada 20 ms;
#       - o computador manda um "ping" por segundo e confere o eco;
#       - conta linhas perdidas, pausas e ecos que não voltaram;
#    4. no macOS, conta os erros USB que o sistema registrou no período;
#    5. diz se a placa PASSOU ou FALHOU.
#
#  Uso:
#    ./testar_placa.sh                 # 5 minutos, acha a porta sozinho
#    ./testar_placa.sh 10              # 10 minutos
#    ./testar_placa.sh 5 /dev/ttyACM0  # escolhe a porta
#
#  Precisa de: arduino-cli (com o core arduino:avr) e python3.
#  Na primeira vez instala o pyserial numa pasta própria (precisa de internet).
#
#  Atenção: o sketch de teste fica gravado na placa no final. Para voltar
#  ao medidor, grave medidor_enchentes de novo.
# =====================================================================
set -u

MINUTOS="${1:-5}"
PORTA="${2:-}"
FQBN="${FQBN:-arduino:avr:uno}"
BAUD=115200
VENV="${HOME}/.cache/testar-placa-venv"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

verde() { printf '\033[32m%s\033[0m\n' "$*"; }
vermelho() { printf '\033[31m%s\033[0m\n' "$*"; }
amarelo() { printf '\033[33m%s\033[0m\n' "$*"; }
passo() { printf '\n\033[1m== %s\033[0m\n' "$*"; }

# ---------- dependências ----------
passo "Conferindo as ferramentas"
if ! command -v arduino-cli >/dev/null 2>&1; then
  vermelho "arduino-cli não encontrado."
  echo "  macOS: brew install arduino-cli"
  echo "  Linux: curl -fsSL https://raw.githubusercontent.com/arduino/arduino-cli/master/install.sh | sh"
  exit 2
fi
if ! arduino-cli core list 2>/dev/null | grep -q '^arduino:avr'; then
  amarelo "Instalando o core arduino:avr (precisa de internet)..."
  if ! { arduino-cli core update-index >/dev/null && arduino-cli core install arduino:avr; }; then
    vermelho "Não consegui instalar o core."; exit 2
  fi
fi
if ! command -v python3 >/dev/null 2>&1; then
  vermelho "python3 não encontrado."; exit 2
fi
if [ ! -x "$VENV/bin/python" ] || ! "$VENV/bin/python" -c 'import serial' 2>/dev/null; then
  amarelo "Preparando o pyserial em $VENV (só na primeira vez)..."
  if ! { python3 -m venv "$VENV" && "$VENV/bin/pip" -q --disable-pip-version-check install pyserial; }; then
    vermelho "Não consegui instalar o pyserial."; exit 2
  fi
fi
verde "ok: $(arduino-cli version | head -1)"

# ---------- porta ----------
passo "Procurando a placa"
if [ -z "$PORTA" ]; then
  for p in /dev/cu.usbmodem* /dev/cu.usbserial* /dev/cu.wchusbserial* /dev/cu.SLAB_USBtoUART* /dev/ttyACM* /dev/ttyUSB*; do
    [ -e "$p" ] && { PORTA="$p"; break; }
  done
fi
if [ -z "$PORTA" ] || [ ! -e "$PORTA" ]; then
  vermelho "Nenhuma placa encontrada. Confira o cabo (tem que ser de dados) e tente outra porta USB."
  exit 1
fi
echo "porta: $PORTA"
arduino-cli board list 2>/dev/null | grep -F "$PORTA" || true
if command -v lsof >/dev/null 2>&1 && lsof "$PORTA" >/dev/null 2>&1; then
  vermelho "Outro programa está usando a porta (painel, Monitor Serial da IDE?). Feche e rode de novo."
  exit 1
fi

# ---------- sketch de teste ----------
mkdir -p "$TMP/teste_usb"
cat > "$TMP/teste_usb/teste_usb.ino" <<'EOF'
// Linha numerada a cada 20 ms + eco das linhas recebidas.
unsigned long n = 0, t0 = 0;
char buf[40];
byte bl = 0;
void setup() {
  Serial.begin(115200);
  Serial.println("PRONTO");
  t0 = millis();
}
void loop() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\n') { buf[bl] = 0; Serial.print("E;"); Serial.println(buf); bl = 0; }
    else if (bl < sizeof(buf) - 1) buf[bl++] = c;
  }
  if (millis() - t0 >= 20) { t0 += 20; Serial.print("N;"); Serial.println(n++); }
}
EOF

passo "Compilando"
arduino-cli compile --fqbn "$FQBN" "$TMP/teste_usb" >/dev/null 2>"$TMP/compile.log" || { vermelho "Falhou ao compilar:"; cat "$TMP/compile.log"; exit 2; }
verde "ok"

passo "Gravando 3 vezes seguidas"
GRAVOU=0
for i in 1 2 3; do
  if arduino-cli upload -p "$PORTA" --fqbn "$FQBN" "$TMP/teste_usb" >"$TMP/up$i.log" 2>&1; then
    verde "gravação $i: ok"; GRAVOU=$((GRAVOU+1))
  else
    vermelho "gravação $i: FALHOU ($(grep -m1 -iE 'error|not in sync|not responding' "$TMP/up$i.log"))"
  fi
  sleep 1
done
if [ "$GRAVOU" -eq 0 ]; then
  vermelho "Nenhuma gravação funcionou."
  echo "Se for um clone, tente o bootloader antigo: FQBN=arduino:avr:nano:cpu=atmega328old $0 $MINUTOS"
  echo
  vermelho "RESULTADO: FALHOU (não grava)"
  exit 1
fi

# ---------- serial ----------
passo "Serial ligada por $MINUTOS min (Ctrl+C para parar antes)"
INICIO_LOG="$(date '+%Y-%m-%d %H:%M:%S')"
trap ':' INT   # Ctrl+C encerra só a leitura; o resultado ainda aparece
"$VENV/bin/python" -I - "$PORTA" "$MINUTOS" "$BAUD" >"$TMP/serial.txt" <<'EOF'
import sys, time, serial
porta, minutos, baud = sys.argv[1], float(sys.argv[2]), int(sys.argv[3])
dur = minutos * 60
def fim(**r):
    for k, v in r.items(): print(f"{k}={v}")
    sys.exit(0)
try:
    s = serial.Serial(porta, baud, timeout=0.05)
except Exception as e:
    fim(erro=f"não abriu a porta: {e}")
time.sleep(2.5)                      # a placa reinicia ao abrir a porta
s.reset_input_buffer()
t0 = time.time(); ult = t0; ultimo_n = None
linhas = perdidas = pausas = reinicios = 0; maior = 0.0
enviados = 0; ecos = set(); prox_ping = t0 + 1; prox_aviso = t0 + 30
buf = b""
try:
    while time.time() - t0 < dur:
        agora = time.time()
        if agora >= prox_ping:
            s.write(f"P{enviados}\n".encode()); enviados += 1; prox_ping += 1
        if agora >= prox_aviso:
            print(f"  {int(agora - t0)} s: {linhas} linhas, {perdidas} perdidas, {pausas} pausas, ecos {len(ecos)}/{enviados}", file=sys.stderr, flush=True)
            prox_aviso += 30
        buf += s.read(s.in_waiting or 1)
        *prontas, buf = buf.split(b"\n")
        for l in prontas:
            l = l.strip()
            if l.startswith(b"N;"):
                try: n = int(l[2:])
                except ValueError: continue
                t = time.time(); gap = t - ult; ult = t
                if linhas: maior = max(maior, gap)
                if linhas and gap > 1.0: pausas += 1
                if ultimo_n is not None:
                    if n < ultimo_n: reinicios += 1
                    elif n > ultimo_n + 1: perdidas += n - ultimo_n - 1
                ultimo_n = n; linhas += 1
            elif l.startswith(b"E;P"):
                ecos.add(l[3:])
            elif l == b"PRONTO" and linhas:
                reinicios += 1
except serial.SerialException as e:
    fim(erro=f"a porta caiu aos {int(time.time() - t0)} s: {e}", linhas=linhas)
except KeyboardInterrupt:
    pass
silencio_final = round(time.time() - ult, 2)
if silencio_final > 1.0: pausas += 1
esperado = int((time.time() - t0) / 0.02)
fim(linhas=linhas, esperado=esperado, perdidas=perdidas, pausas=pausas, maior_pausa=round(maior, 2),
    silencio_final=silencio_final, reinicios=reinicios, ecos=len(ecos), pings=enviados)
EOF
trap - INT

# lê o resultado
v() { grep -m1 "^$1=" "$TMP/serial.txt" | cut -d= -f2-; }
ERRO="$(v erro)"; LINHAS="$(v linhas)"; ESPERADO="$(v esperado)"; PERDIDAS="$(v perdidas)"
PAUSAS="$(v pausas)"; MAIOR="$(v maior_pausa)"; SILENCIO="$(v silencio_final)"
REINICIOS="$(v reinicios)"; ECOS="$(v ecos)"; PINGS="$(v pings)"

# ---------- erros USB no sistema ----------
ERROS_USB="?"
if [ "$(uname)" = "Darwin" ]; then
  ERROS_USB="$(/usr/bin/log show --start "$INICIO_LOG" --style compact --predicate 'process == "kernel" AND (eventMessage CONTAINS "transaction error" OR eventMessage CONTAINS "e00002ed" OR eventMessage CONTAINS "enumeration failures")' 2>/dev/null | grep -vc '^Timestamp')"
elif dmesg >/dev/null 2>&1; then
  ERROS_USB="$(dmesg 2>/dev/null | grep -ciE 'usb.*(error -71|error -110|device descriptor read|not accepting address|disconnect)')"
fi

# ---------- veredito ----------
passo "Resultado"
echo "gravações:      $GRAVOU de 3"
if [ -n "$ERRO" ]; then
  echo "serial:         $ERRO"
else
  echo "linhas:         $LINHAS de ~$ESPERADO"
  echo "perdidas:       $PERDIDAS"
  echo "pausas > 1 s:   $PAUSAS (maior: ${MAIOR}s, silêncio no fim: ${SILENCIO}s)"
  echo "reinícios:      $REINICIOS"
  echo "eco (PC→placa): $ECOS de $PINGS"
fi
echo "erros USB:      $ERROS_USB"

FALHAS=()
[ "$GRAVOU" -lt 3 ] && FALHAS+=("gravação falhou $((3-GRAVOU))x")
if [ -n "$ERRO" ]; then
  FALHAS+=("$ERRO")
else
  [ "${LINHAS:-0}" -lt $(( ${ESPERADO:-1} * 95 / 100 )) ] && FALHAS+=("chegaram menos de 95% das linhas")
  [ "${PERDIDAS:-0}" -gt 0 ] && FALHAS+=("linhas perdidas")
  [ "${PAUSAS:-0}" -gt 0 ] && FALHAS+=("a serial parou por mais de 1 s")
  [ "${REINICIOS:-0}" -gt 0 ] && FALHAS+=("a placa reiniciou sozinha")
  [ "${ECOS:-0}" -lt $(( ${PINGS:-0} - 1 )) ] && FALHAS+=("ecos não voltaram")
fi
[ "$ERROS_USB" != "?" ] && [ "$ERROS_USB" -gt 0 ] && FALHAS+=("o sistema registrou $ERROS_USB erros USB")

echo
if [ ${#FALHAS[@]} -eq 0 ]; then
  verde "RESULTADO: PASSOU, a placa serve para o projeto."
  exit 0
else
  vermelho "RESULTADO: FALHOU"
  for f in "${FALHAS[@]}"; do vermelho "  - $f"; done
  exit 1
fi
