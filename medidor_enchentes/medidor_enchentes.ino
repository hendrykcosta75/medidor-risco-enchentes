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
//  Comandos pela Serial (os mesmos do teste_hardware, para a aba Saude do
//  painel conferir a montagem sem regravar a placa):
//    l = teste dos LEDs um por um     1-6 = segura um LED   a = acende/apaga todos
//    d = diagnostico dos LEDs         u = diagnostico do HC-SR04
//    b = bipa o buzzer                r = mostra uma leitura   h = ajuda
//  Durante um teste o loop normal pausa e volta sozinho no fim.
//
//  Modo de simulacao (aba Simulacao do painel): a linha
//        S<nivel_pct>,<chuva_pct>      ex.: S75,40
//  faz o loop usar esses valores no lugar dos sensores, com o mesmo indice,
//  histerese, LEDs, pisca e buzzer. "S*,<chuva>" simula o HC-SR04 sem eco
//  (o nivel fica congelado). "S-" volta aos sensores, e a placa volta
//  sozinha se nenhum S chegar por SIM_TIMEOUT_MS.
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
bool  MOSTRAR_LEITURA_BRUTA     = true;  // depois de cada DADOS, uma linha
                                         // "dist=...cm  chuva_adc=..." (aba Saude)
unsigned long SIM_TIMEOUT_MS     = 3000;  // sem S por este tempo: volta aos sensores
unsigned long LEDS_MANUAIS_MS    = 60000; // LED segurado pela aba Saude volta ao normal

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

// modo de simulacao (linhas S)
bool  simulando = false;
int   simNivelPct = 0;
int   simChuvaPct = 0;
bool  simSemEco = false;
unsigned long ultimoSim = 0;

// LEDs controlados pela aba Saude (o loop nao mexe neles enquanto isso)
bool  ledsManuais = false;
bool  ledsFixos = false;
unsigned long ledsManuaisDesde = 0;

// leitura da serial: comandos de uma letra vao para uma fila; uma linha que
// comeca com 'S' e lida inteira ate o '\n', sem passar pela fila
char  linhaSim[16];
int   tamLinhaSim = -1;                // -1 = nao esta no meio de uma linha S
char  filaComandos[8];
int   nFila = 0;

void lerSerial();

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
    lerSerial();                       // nao deixa o buffer da serial encher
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
  if (ledsManuais) return;             // a aba Saude esta com os LEDs
  for (int i = 0; i < N_LEDS - 1; i++) {
    bool aceso = MODO_BARRA ? (i <= faixa) : (i == faixa);
    digitalWrite(PINO_LED[i], aceso ? HIGH : LOW);
  }
  // ultimo LED: tratado em atualizarPisca()
  if (faixa == N_LEDS - 1 && BUZZER_ATIVO) tone(PINO_BUZZER, 2000);
  else noTone(PINO_BUZZER);
}

void atualizarPisca() {
  if (ledsManuais) return;
  int ultimo = N_LEDS - 1;
  if (faixaAtual == ultimo) {
    bool ligado = (millis() / PISCA_MS) % 2 == 0;
    digitalWrite(PINO_LED[ultimo], ligado ? HIGH : LOW);
  } else {
    digitalWrite(PINO_LED[ultimo], LOW);
  }
}

// ---------------------------------------------------------------------
//  Testes da montagem (as mesmas mensagens do teste_hardware)
// ---------------------------------------------------------------------

void apagarLeds() {
  for (int i = 0; i < N_LEDS; i++) digitalWrite(PINO_LED[i], LOW);
}

void testarLeds() {
  ledsManuais = true;
  ledsFixos = false;
  noTone(PINO_BUZZER);
  apagarLeds();
  Serial.println(F("TESTE LEDs: um por um, D7 a D2..."));
  for (int i = 0; i < N_LEDS; i++) {
    Serial.print(F("  LED no pino D"));
    Serial.println(PINO_LED[i]);
    digitalWrite(PINO_LED[i], HIGH);
    delay(1200);
    digitalWrite(PINO_LED[i], LOW);
  }
  Serial.println(F("TESTE LEDs: todos juntos..."));
  for (int i = 0; i < N_LEDS; i++) digitalWrite(PINO_LED[i], HIGH);
  delay(800);
  apagarLeds();
  Serial.println(F("TESTE LEDs: fim"));
  ledsManuais = false;                 // volta a mostrar a faixa
}

void testarBuzzer() {
  Serial.println(F("TESTE buzzer: 3 bips..."));
  for (int i = 0; i < 3; i++) {
    tone(PINO_BUZZER, 2000);
    delay(200);
    noTone(PINO_BUZZER);
    delay(200);
  }
  Serial.println(F("TESTE buzzer: fim"));
}

void imprimirLeitura(float d, int adc, bool explicar) {
  Serial.print(F("dist="));
  if (d < 0) Serial.print(F("SEM ECO"));
  else {
    Serial.print(d, 1);
    Serial.print(F("cm"));
  }
  Serial.print(F("  chuva_adc="));
  Serial.print(adc);
  if (explicar) Serial.print(F(" (seco ~1023, molhado ~300, cabo solto = 0 ou valor fixo estranho)"));
  Serial.println();
}

void mostrarLeitura() {
  imprimirLeitura(medirDistanciaCm(), analogRead(PINO_CHUVA), true);
}

void alternarLedsFixos() {
  ledsFixos = !ledsFixos;
  ledsManuais = ledsFixos;             // apagar devolve os LEDs ao loop
  ledsManuaisDesde = millis();
  for (int i = 0; i < N_LEDS; i++) digitalWrite(PINO_LED[i], ledsFixos ? HIGH : LOW);
  Serial.println(ledsFixos ? F("Todos os LEDs LIGADOS (a apaga)") : F("LEDs apagados"));
}

// Liga o pull-up interno do pino e le com digitalRead. Com LED + resistor
// indo ao GND, a tensao fica presa na queda do LED (~1-2 V) e a leitura da
// LOW. Sem caminho para o GND ou com LED invertido, o pino sobe a 5 V e da
// HIGH.
void diagnosticarLeds() {
  ledsManuais = true;
  ledsFixos = false;
  apagarLeds();
  Serial.println(F("=== Diagnostico dos LEDs (pull-up) ==="));
  Serial.println(F("pino  leitura"));
  for (int i = 0; i < N_LEDS; i++) {
    int p = PINO_LED[i];
    pinMode(p, INPUT_PULLUP);
    delay(5);
    int v = digitalRead(p);
    Serial.print(F("D"));
    Serial.print(p);
    Serial.print(F("    "));
    if (v == LOW) Serial.println(F("conduz (caminho ate o GND ok)"));
    else Serial.println(F("SEM CAMINHO - LED invertido, resistor solto ou sem GND"));
    pinMode(p, OUTPUT);
    digitalWrite(p, LOW);
  }
  ledsManuais = false;
}

void segurarLed(int idx) {
  ledsManuais = true;
  ledsFixos = false;
  ledsManuaisDesde = millis();
  for (int i = 0; i < N_LEDS; i++) digitalWrite(PINO_LED[i], i == idx ? HIGH : LOW);
  Serial.print(F("LED do pino D"));
  Serial.print(PINO_LED[idx]);
  Serial.println(F(" ligado (aperte outro numero para trocar, 'a' apaga)"));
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
  int v9 = medirPinoComPullup(PINO_TRIG);
  int v10 = medirPinoComPullup(PINO_ECHO);
  Serial.println(F("=== Diagnostico do HC-SR04 ==="));
  Serial.print(F("D9:  ")); Serial.println(v9);
  Serial.print(F("D10: ")); Serial.println(v10);
  bool echoNoD10 = v10 < 200;
  bool echoNoD9  = v9 < 200;
  if (echoNoD10 && !echoNoD9) Serial.println(F("ECHO esta no D10, TRIG no D9 (ligacao do codigo)."));
  else if (echoNoD9 && !echoNoD10) Serial.println(F("ECHO esta no D9 - fios invertidos!"));
  else if (echoNoD9 && echoNoD10) Serial.println(F("Os dois pinos em ~0: curto ou os dois fios no GND."));
  else Serial.println(F("Nenhum pino no ~0: fio do ECHO solto, mal contato ou sensor sem 5V."));
  Serial.println(F("Use um obstaculo a 10-30 cm (abaixo de ~2 cm o sensor nao mede)."));
  pinMode(PINO_TRIG, OUTPUT);
  pinMode(PINO_ECHO, INPUT);
}

void ajuda() {
  Serial.println(F("Comandos: l=teste LEDs  1-6=segura um LED  a=acende todos  d=diagnostico  u=ultrassonico  b=buzzer  r=leitura  h=ajuda  S<nivel>,<chuva>=simula  S-=sensores"));
}

// ---------------------------------------------------------------------
//  Serial: comandos de uma letra e linhas S (simulacao)
// ---------------------------------------------------------------------

// Sai da simulacao: o nivel volta a vir so do sensor (sem herdar o valor
// simulado no filtro) e a faixa e recalculada do zero.
void sairDaSimulacao() {
  simulando = false;
  nivelFiltrado = -1;
  faixaAtual = 0;
}

// "S75,40", "S*,45" (sem eco) ou "S-" (sem o 'S' do comeco).
void tratarLinhaSim(const char* t) {
  if (t[0] == '-' && t[1] == 0) {
    if (simulando) {
      sairDaSimulacao();
      Serial.println(F("SIM: desligada, voltando aos sensores"));
    }
    return;
  }
  const char* virgula = strchr(t, ',');
  if (!virgula) return;                // linha estranha: ignora
  bool semEco = t[0] == '*';
  int nivel = semEco ? 0 : atoi(t);
  int chuva = atoi(virgula + 1);
  if (nivel < 0 || nivel > 100 || chuva < 0 || chuva > 100) return;
  if (!simulando) {
    simulando = true;
    faixaAtual = 0;                    // como um Uno recem-ligado, igual a previa do painel
    Serial.println(F("SIM: ligada (S- ou 3 s sem S voltam aos sensores)"));
  }
  simSemEco = semEco;
  if (!semEco) simNivelPct = nivel;
  simChuvaPct = chuva;
  ultimoSim = millis();
}

void lerSerial() {
  while (Serial.available()) {
    char c = Serial.read();
    if (tamLinhaSim >= 0) {            // no meio de uma linha S
      if (c == '\n' || c == '\r') {
        linhaSim[tamLinhaSim] = 0;
        tratarLinhaSim(linhaSim);
        tamLinhaSim = -1;
      } else if (tamLinhaSim < (int)sizeof(linhaSim) - 1) {
        linhaSim[tamLinhaSim++] = c;
      } else {
        tamLinhaSim = -1;              // longa demais: descarta
      }
    } else if (c == 'S') {
      tamLinhaSim = 0;
    } else if (c != '\n' && c != '\r' && c != ' ' && nFila < (int)sizeof(filaComandos)) {
      filaComandos[nFila++] = c;       // roda no loop, fora da medicao
    }
  }
}

void executarComando(char c) {
  if (c >= 'A' && c <= 'Z') c = c - 'A' + 'a';
  if (c == 'l') testarLeds();
  else if (c == 'a') alternarLedsFixos();
  else if (c == 'd') diagnosticarLeds();
  else if (c >= '1' && c <= '6') segurarLed(c - '1');
  else if (c == 'u') diagnosticarUltrassonico();
  else if (c == 'b') testarBuzzer();
  else if (c == 'r') mostrarLeitura();
  else if (c == 'h') ajuda();
}

void executarFila() {
  while (nFila > 0) {
    char c = filaComandos[0];
    for (int i = 1; i < nFila; i++) filaComandos[i - 1] = filaComandos[i];
    nFila--;
    executarComando(c);
    lerSerial();                       // um teste longo nao pode perder linhas S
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
  Serial.println(F("Medidor de enchentes pronto."));
  Serial.println(F("DADOS;nivel_cm;nivel_pct;volume_l;chuva_pct;indice;faixa"));
}

void loop() {
  lerSerial();
  executarFila();

  if (simulando && millis() - ultimoSim > SIM_TIMEOUT_MS) {
    sairDaSimulacao();
    Serial.println(F("SIM: 3 s sem comandos, voltando aos sensores"));
  }
  if (ledsManuais && millis() - ledsManuaisDesde > LEDS_MANUAIS_MS) {
    ledsManuais = false;
    ledsFixos = false;
    Serial.println(F("LEDs apagados (voltam a mostrar a faixa)"));
  }

  int chuvaPct;
  if (simulando) {
    // a simulacao entra depois do filtro: o painel ja manda o nivel filtrado
    if (!simSemEco) nivelFiltrado = simNivelPct * ALTURA_MAXIMA_AGUA_CM / 100.0;
    chuvaPct = simChuvaPct < CHUVA_MINIMA_PCT ? 0 : simChuvaPct;
    delay(20);
  } else {
    float distancia = medirDistanciaMedianaCm();
    ultimaDistancia = distancia;
    if (distancia > 0) {
      float nivel = DISTANCIA_SENSOR_FUNDO_CM - distancia;
      nivel = constrain(nivel, 0, DISTANCIA_SENSOR_FUNDO_CM);
      if (nivelFiltrado < 0) nivelFiltrado = nivel;
      else nivelFiltrado = ALFA * nivel + (1 - ALFA) * nivelFiltrado;
    }
    chuvaPct = lerChuvaPct();
    if (simulando) return;             // um S chegou durante a medicao: ela nao vale mais
  }

  if (nivelFiltrado >= 0) {
    int nivelPct = constrain((int)(nivelFiltrado * 100.0 / ALTURA_MAXIMA_AGUA_CM + 0.5), 0, 100);
    int indice = constrain((int)(nivelPct + chuvaPct * PESO_CHUVA + 0.5), 0, 100);

    faixaAtual = calcularFaixa(indice);
    mostrarFaixa(faixaAtual);

    if (millis() - ultimoEnvio >= INTERVALO_ENVIO_MS) {
      ultimoEnvio = millis();
      float volumeL = COMPRIMENTO_CM * LARGURA_CM * nivelFiltrado / 1000.0;
      Serial.print(F("DADOS;"));
      Serial.print(nivelFiltrado, 1); Serial.print(";");
      Serial.print(nivelPct);         Serial.print(";");
      Serial.print(volumeL, 2);       Serial.print(";");
      Serial.print(chuvaPct);         Serial.print(";");
      Serial.print(indice);           Serial.print(";");
      Serial.print(faixaAtual + 1);
      if (MOSTRAR_BRUTO) {               // fora do CSV, so para depurar
        Serial.print(F("  chuva "));
        Serial.print(nomeChuva(chuvaPct));
        Serial.print(F(" dist_cm="));
        Serial.print(ultimaDistancia, 1);
        Serial.print(F(" adc="));
        Serial.print(ultimoAdc);
      }
      Serial.println();
      if (MOSTRAR_LEITURA_BRUTA && !simulando) imprimirLeitura(ultimaDistancia, ultimoAdc, false);
    }
  } else if (MOSTRAR_LEITURA_BRUTA && !simulando && millis() - ultimoEnvio >= INTERVALO_ENVIO_MS) {
    // ainda sem eco: a aba Saude continua vendo os sensores
    ultimoEnvio = millis();
    lerChuvaPct();
    imprimirLeitura(ultimaDistancia, ultimoAdc, false);
  }
  atualizarPisca();
}
