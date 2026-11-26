// =====================================================================
//  Teste de hardware - Medidor de Risco de Enchentes (IC/UFAL)
//  Confere a montagem na protoboard antes de gravar o codigo principal.
//
//  Ao ligar/resetar:
//    1) acende cada LED em sequencia (D7 -> D2) para conferir cor/posicao
//    2) bipa o buzzer (D8)
//    3) entra no modo de leitura continua: distancia (HC-SR04 em D9/D10)
//       e valor bruto do sensor de chuva (A0) a cada segundo
//
//  Comandos pelo Monitor Serial (9600):
//    l = repete o teste dos LEDs
//    a = deixa todos os LEDs acesos (aperte de novo para apagar)
//    d = diagnostico eletrico dos LEDs (pull-up interno)
//    b = bipa o buzzer
//    r = mostra uma leitura na hora
//    h = ajuda
// =====================================================================

const int N_LEDS = 6;
const int PINO_LED[N_LEDS] = {7, 6, 5, 4, 3, 2};
const int PINO_BUZZER = 8;
const int PINO_TRIG = 9;
const int PINO_ECHO = 10;
const int PINO_CHUVA = A0;

unsigned long ultimaLeitura = 0;
const unsigned long INTERVALO_MS = 1000;
bool ledsFixos = false;

float medirDistanciaCm() {
  digitalWrite(PINO_TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(PINO_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PINO_TRIG, LOW);
  unsigned long us = pulseIn(PINO_ECHO, HIGH, 30000);
  if (us == 0) return -1;  // sem eco: sensor desconectado ou fora de alcance
  return us / 58.0;
}

void apagarLeds() {
  for (int i = 0; i < N_LEDS; i++) digitalWrite(PINO_LED[i], LOW);
}

void testarLeds() {
  Serial.println("TESTE LEDs: um por um, D7 a D2...");
  for (int i = 0; i < N_LEDS; i++) {
    Serial.print("  LED no pino D");
    Serial.println(PINO_LED[i]);
    digitalWrite(PINO_LED[i], HIGH);
    delay(1200);
    digitalWrite(PINO_LED[i], LOW);
  }
  Serial.println("TESTE LEDs: todos juntos...");
  for (int i = 0; i < N_LEDS; i++) digitalWrite(PINO_LED[i], HIGH);
  delay(800);
  apagarLeds();
  Serial.println("TESTE LEDs: fim");
}

void testarBuzzer() {
  Serial.println("TESTE buzzer: 3 bips...");
  for (int i = 0; i < 3; i++) {
    tone(PINO_BUZZER, 2000);
    delay(200);
    noTone(PINO_BUZZER);
    delay(200);
  }
  Serial.println("TESTE buzzer: fim");
}

void mostrarLeitura() {
  float d = medirDistanciaCm();
  int adc = analogRead(PINO_CHUVA);

  Serial.print("dist=");
  if (d < 0) Serial.print("SEM ECO");
  else {
    Serial.print(d, 1);
    Serial.print("cm");
  }

  Serial.print("  chuva_adc=");
  Serial.print(adc);
  Serial.print(" (seco ~1023, molhado ~300, cabo solto = 0 ou valor fixo estranho)");
  Serial.println();
}

void alternarLedsFixos() {
  ledsFixos = !ledsFixos;
  for (int i = 0; i < N_LEDS; i++) digitalWrite(PINO_LED[i], ledsFixos ? HIGH : LOW);
  Serial.println(ledsFixos ? "Todos os LEDs LIGADOS (a apaga)" : "LEDs apagados");
}

// Liga o pull-up interno do pino e le com digitalRead. Com LED + resistor
// indo ao GND, a tensao fica presa na queda do LED (~1-2 V) e a leitura da
// LOW. Sem caminho para o GND ou com LED invertido, o pino sobe a 5 V e da
// HIGH.
void diagnosticarLeds() {
  ledsFixos = false;
  for (int i = 0; i < N_LEDS; i++) digitalWrite(PINO_LED[i], LOW);
  Serial.println("=== Diagnostico dos LEDs (pull-up) ===");
  Serial.println("pino  leitura");
  for (int i = 0; i < N_LEDS; i++) {
    int p = PINO_LED[i];
    pinMode(p, INPUT_PULLUP);
    delay(5);
    int v = digitalRead(p);
    Serial.print("D");
    Serial.print(p);
    Serial.print("    ");
    if (v == LOW) Serial.println("conduz (caminho ate o GND ok)");
    else Serial.println("SEM CAMINHO - LED invertido, resistor solto ou sem GND");
    pinMode(p, OUTPUT);
    digitalWrite(p, LOW);
  }
}

void segurarLed(int idx) {
  ledsFixos = false;
  for (int i = 0; i < N_LEDS; i++) {
    digitalWrite(PINO_LED[i], i == idx ? HIGH : LOW);
  }
  Serial.print("LED do pino D");
  Serial.print(PINO_LED[idx]);
  Serial.println(" ligado (aperte outro numero para trocar, 'a' apaga)");
}

// Com o sensor alimentado, o ECHO fica em LOW quando nao ha eco. Ligando o
// pull-up no pino do ECHO, um fio conectado ao sensor puxa a leitura para
// ~0. Se o pino ficar em ~1023, o fio esta solto ou o sensor sem alimentacao.
int medirPinoComPullup(int p) {
  pinMode(p, INPUT_PULLUP);
  delay(5);
  int v = analogRead(p);
  pinMode(p, INPUT);
  return v;
}

void diagnosticarUltrassonico() {
  pinMode(PINO_TRIG, OUTPUT);
  digitalWrite(PINO_TRIG, LOW);
  int v9 = medirPinoComPullup(9);
  int v10 = medirPinoComPullup(10);
  Serial.println("=== Diagnostico do HC-SR04 ===");
  Serial.print("D9:  "); Serial.println(v9);
  Serial.print("D10: "); Serial.println(v10);
  bool echoNoD10 = v10 < 200;
  bool echoNoD9  = v9 < 200;
  if (echoNoD10 && !echoNoD9) Serial.println("ECHO esta no D10, TRIG no D9 (ligacao do codigo).");
  else if (echoNoD9 && !echoNoD10) Serial.println("ECHO esta no D9 - fios invertidos!");
  else if (echoNoD9 && echoNoD10) Serial.println("Os dois pinos em ~0: curto ou os dois fios no GND.");
  else Serial.println("Nenhum pino no ~0: fio do ECHO solto, mal contato ou sensor sem 5V.");
  Serial.println("Use um obstaculo a 10-30 cm (abaixo de ~2 cm o sensor nao mede).");
  pinMode(PINO_TRIG, OUTPUT);
  pinMode(PINO_ECHO, INPUT);
}

void ajuda() {
  Serial.println("Comandos: l=teste LEDs  1-6=segura um LED  a=acende todos  d=diagnostico  u=ultrassonico  b=buzzer  r=leitura  h=ajuda");
}

void setup() {
  Serial.begin(9600);

  pinMode(PINO_TRIG, OUTPUT);
  pinMode(PINO_ECHO, INPUT);
  pinMode(PINO_BUZZER, OUTPUT);
  for (int i = 0; i < N_LEDS; i++) pinMode(PINO_LED[i], OUTPUT);
  apagarLeds();

  Serial.println();
  Serial.println("=== Teste de hardware - Medidor de Enchentes ===");
  testarLeds();
  Serial.println("Buzzer nao testado no boot: use o comando b.");
  Serial.println("Lendo sensores a cada 1 s. Aproxime a mao do HC-SR04 e");
  Serial.println("encoste o dedo/molhe a placa do sensor de chuva para ver variar.");
  ajuda();
}

void loop() {
  if (Serial.available()) {
    char c = Serial.read();
    if (c == 'l' || c == 'L') { ledsFixos = false; testarLeds(); }
    else if (c == 'a' || c == 'A') alternarLedsFixos();
    else if (c == 'd' || c == 'D') diagnosticarLeds();
    else if (c >= '1' && c <= '6') segurarLed(c - '1');
    else if (c == 'u' || c == 'U') diagnosticarUltrassonico();
    else if (c == 'b' || c == 'B') testarBuzzer();
    else if (c == 'r' || c == 'R') mostrarLeitura();
    else if (c == 'h' || c == 'H') ajuda();
  }

  if (millis() - ultimaLeitura >= INTERVALO_MS) {
    ultimaLeitura = millis();
    mostrarLeitura();
  }
}
