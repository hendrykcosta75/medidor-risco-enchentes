// =====================================================================
//  Medidor de Risco de Enchentes - Introducao a Engenharia - IC/UFAL
//  Maquete: reservatorio em forma de paralelepipedo simulando um rio.
//
//  - HC-SR04 preso no topo do reservatorio, apontado para baixo, mede a
//    distancia ate a superficie da agua -> nivel da agua.
//  - Sensor de chuva YL-83/FC-37 (saida analogica AO) mede a intensidade
//    da chuva sobre a placa.
//  - O nivel e a chuva viram um "indice de risco" de 0 a 100%. Um
//    gradiente de 6 LEDs mostra o risco: so o LED da faixa atual fica
//    aceso (ou a barra inteira ate ele, se MODO_BARRA = true).
//    No risco maximo o ultimo LED pisca e o buzzer toca.
//  - A cada INTERVALO_ENVIO_MS envia pela Serial (9600):
//        DADOS;nivel_cm;nivel_pct;volume_l;chuva_pct;indice;faixa
//
//  No Tinkercad o sensor de chuva e simulado por um potenciometro no A0.
// =====================================================================


// ---------------------------------------------------------------------
//  CONFIGURACAO - ajuste estes valores para a sua montagem
// ---------------------------------------------------------------------

// --- Reservatorio (medidas internas, em cm) ---
float DISTANCIA_SENSOR_FUNDO_CM = 25.0;  // do sensor ate o fundo (reservatorio vazio)
float ALTURA_MAXIMA_AGUA_CM     = 20.0;  // nivel de "transbordo" (100%). Deixe pelo
                                         // menos 3 cm entre esse nivel e o sensor:
                                         // o HC-SR04 nao mede abaixo de ~2 cm.
float COMPRIMENTO_CM            = 30.0;  // so para calcular o volume em litros
float LARGURA_CM                = 20.0;

// --- Sensor de chuva (calibracao) ---
// Leia o valor bruto no Monitor Serial (MOSTRAR_BRUTO = true) com a placa
// seca e depois molhada, e copie os numeros aqui.
int   CHUVA_ADC_SECO            = 1023;  // leitura com a placa seca
int   CHUVA_ADC_MOLHADO         = 250;   // leitura com a placa encharcada (medido: ~135-330)
                                         // (no sensor real costuma ficar entre 250 e 400)

// --- Calculo do risco ---
// indice (0..100) = nivel_pct + chuva_pct * PESO_CHUVA, limitado a 100.
// Ex.: com PESO_CHUVA 0.30, chuva forte (100%) soma ate 30 pontos ao risco.
float PESO_CHUVA                = 0.30;
int   CHUVA_MINIMA_PCT          = 10;    // abaixo disso considera "sem chuva" (gotas soltas)

// Faixas do gradiente: o LED i acende quando indice >= LIMIAR_LED[i].
// Precisa ter um valor por LED, em ordem crescente, comecando em 0.
const int N_LEDS = 6;
int   LIMIAR_LED[N_LEDS]        = {0, 20, 40, 60, 75, 90};
int   HISTERESE_PCT             = 3;     // evita o LED ficar trocando na fronteira

bool  MODO_BARRA                = false; // false = so o LED da faixa atual
                                         // true  = acende todos ate a faixa atual
bool  BUZZER_ATIVO              = true;  // toca o buzzer na ultima faixa
int   PISCA_MS                  = 300;   // velocidade do pisca na ultima faixa

// --- Filtro do ultrassonico (ondulacoes da agua) ---
int   N_LEITURAS                = 9;     // leituras por medicao (usa a mediana)
int   INTERVALO_LEITURA_MS      = 60;    // HC-SR04 pede >= 60 ms entre pulsos
float ALFA                      = 0.4;   // media movel: peso da medicao nova (0..1)

// --- Serial ---
unsigned long INTERVALO_ENVIO_MS = 1000;
bool  MOSTRAR_BRUTO             = false; // true = mostra tambem distancia, ADC e o
                                         // nome da chuva (quebra o CSV; so para testes)

// --- Pinos ---
const int PINO_TRIG             = 9;
const int PINO_ECHO             = 10;
const int PINO_CHUVA            = A0;    // saida AO do sensor de chuva
const int PINO_BUZZER           = 8;
// LEDs do gradiente, do menor para o maior risco (da esquerda para a
// direita na protoboard):
//                                 verde verde amarelo laranja vermelho vermelho(pisca)
const int PINO_LED[N_LEDS]      = {7,    6,    5,      4,      3,       2};

// ---------------------------------------------------------------------
//  Fim da configuracao
// ---------------------------------------------------------------------

const int MAX_LEITURAS = 25;
float nivelFiltrado = -1;   // -1 = ainda sem medicao valida
int   faixaAtual = 0;
unsigned long ultimoEnvio = 0;
float ultimaDistancia = -1;
int   ultimoAdc = 0;

float medirDistanciaCm() {
  digitalWrite(PINO_TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(PINO_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PINO_TRIG, LOW);
  unsigned long us = pulseIn(PINO_ECHO, HIGH, 30000);
  if (us == 0) return -1;              // sem eco
  return us / 58.0;
}

// Mediana de varias leituras: descarta picos de onda e ecos falsos.
float medirDistanciaMedianaCm() {
  float v[MAX_LEITURAS];
  int total = constrain(N_LEITURAS, 1, MAX_LEITURAS);
  int n = 0;
  for (int i = 0; i < total; i++) {
    float d = medirDistanciaCm();
    if (d > 0) v[n++] = d;
    delay(INTERVALO_LEITURA_MS);
    atualizarPisca();                  // mantem o pisca suave durante a medicao
  }
  if (n == 0) return -1;
  for (int i = 1; i < n; i++) {        // insertion sort
    float x = v[i];
    int j = i - 1;
    while (j >= 0 && v[j] > x) { v[j + 1] = v[j]; j--; }
    v[j + 1] = x;
  }
  return v[n / 2];
}

int lerChuvaPct() {
  long soma = 0;
  for (int i = 0; i < 10; i++) soma += analogRead(PINO_CHUVA);
  ultimoAdc = soma / 10;
  long pct = map(ultimoAdc, CHUVA_ADC_SECO, CHUVA_ADC_MOLHADO, 0, 100);
  pct = constrain(pct, 0, 100);
  if (pct < CHUVA_MINIMA_PCT) pct = 0;
  return pct;
}

const char* nomeChuva(int pct) {
  if (pct == 0) return "sem chuva";
  if (pct < 35) return "fraca";
  if (pct < 70) return "moderada";
  return "forte";
}

// Escolhe a faixa (0..N_LEDS-1) com histerese.
int calcularFaixa(int indice) {
  int faixa = faixaAtual;
  // sobe enquanto passar do proximo limiar
  while (faixa < N_LEDS - 1 && indice >= LIMIAR_LED[faixa + 1]) faixa++;
  // desce so quando ficar abaixo do limiar atual menos a histerese
  while (faixa > 0 && indice < LIMIAR_LED[faixa] - HISTERESE_PCT) faixa--;
  return faixa;
}

void mostrarFaixa(int faixa) {
  for (int i = 0; i < N_LEDS - 1; i++) {
    bool aceso = MODO_BARRA ? (i <= faixa) : (i == faixa);
    digitalWrite(PINO_LED[i], aceso ? HIGH : LOW);
  }
  // ultimo LED: tratado em atualizarPisca()
  if (faixa == N_LEDS - 1 && BUZZER_ATIVO) tone(PINO_BUZZER, 2000);
  else noTone(PINO_BUZZER);
}

void atualizarPisca() {
  int ultimo = N_LEDS - 1;
  if (faixaAtual == ultimo) {
    bool ligado = (millis() / PISCA_MS) % 2 == 0;
    digitalWrite(PINO_LED[ultimo], ligado ? HIGH : LOW);
  } else {
    digitalWrite(PINO_LED[ultimo], LOW);
  }
}

void setup() {
  Serial.begin(9600);
  pinMode(PINO_TRIG, OUTPUT);
  pinMode(PINO_ECHO, INPUT);
  pinMode(PINO_BUZZER, OUTPUT);
  for (int i = 0; i < N_LEDS; i++) {
    pinMode(PINO_LED[i], OUTPUT);
    digitalWrite(PINO_LED[i], HIGH);   // teste rapido dos LEDs ao ligar
  }
  delay(500);
  for (int i = 0; i < N_LEDS; i++) digitalWrite(PINO_LED[i], LOW);
  Serial.println("Medidor de enchentes pronto.");
  Serial.println("DADOS;nivel_cm;nivel_pct;volume_l;chuva_pct;indice;faixa");
}

void loop() {
  float distancia = medirDistanciaMedianaCm();
  ultimaDistancia = distancia;
  if (distancia > 0) {
    float nivel = DISTANCIA_SENSOR_FUNDO_CM - distancia;
    nivel = constrain(nivel, 0, DISTANCIA_SENSOR_FUNDO_CM);
    if (nivelFiltrado < 0) nivelFiltrado = nivel;
    else nivelFiltrado = ALFA * nivel + (1 - ALFA) * nivelFiltrado;
  }

  if (nivelFiltrado >= 0) {
    int nivelPct = constrain((int)(nivelFiltrado * 100.0 / ALTURA_MAXIMA_AGUA_CM + 0.5), 0, 100);
    int chuvaPct = lerChuvaPct();
    int indice = constrain((int)(nivelPct + chuvaPct * PESO_CHUVA + 0.5), 0, 100);

    faixaAtual = calcularFaixa(indice);
    mostrarFaixa(faixaAtual);

    if (millis() - ultimoEnvio >= INTERVALO_ENVIO_MS) {
      ultimoEnvio = millis();
      float volumeL = COMPRIMENTO_CM * LARGURA_CM * nivelFiltrado / 1000.0;
      Serial.print("DADOS;");
      Serial.print(nivelFiltrado, 1); Serial.print(";");
      Serial.print(nivelPct);         Serial.print(";");
      Serial.print(volumeL, 2);       Serial.print(";");
      Serial.print(chuvaPct);         Serial.print(";");
      Serial.print(indice);           Serial.print(";");
      Serial.print(faixaAtual + 1);
      if (MOSTRAR_BRUTO) {               // fora do CSV, so para depurar
        Serial.print("  chuva ");
        Serial.print(nomeChuva(chuvaPct));
        Serial.print(" dist_cm=");
        Serial.print(ultimaDistancia, 1);
        Serial.print(" adc=");
        Serial.print(ultimoAdc);
      }
      Serial.println();
    }
  }
  atualizarPisca();
}
