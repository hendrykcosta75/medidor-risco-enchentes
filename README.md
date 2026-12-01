<p align="center">
  <img src="docs/img/logo-medidor-de-enchente.png" alt="Medidor de Enchente: o título enchendo de água, da tela de abertura do painel" width="760">
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-MIT-22c55e" alt="Licença MIT"></a>
  <img src="https://img.shields.io/badge/Arduino-Uno-00878F?logo=arduino&logoColor=white" alt="Arduino Uno">
  <img src="https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white" alt="Next.js 15">
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5">
  <img src="https://img.shields.io/badge/Python-FastAPI-3776AB?logo=python&logoColor=white" alt="Python com FastAPI">
  <a href="https://github.com/hendrykcosta75/medidor-risco-enchentes/releases/tag/uno-v1.1.0"><img src="https://img.shields.io/badge/firmware-uno--v1.1.0-0ea5e9" alt="Firmware uno-v1.1.0"></a>
  <a href="https://github.com/hendrykcosta75/medidor-risco-enchentes/releases/tag/dashboard-v1.1.0"><img src="https://img.shields.io/badge/painel-dashboard--v1.1.0-6366f1" alt="Painel dashboard-v1.1.0"></a>
  <img src="https://img.shields.io/badge/status-em%20desenvolvimento-f59e0b" alt="Status: em desenvolvimento">
</p>

# Medidor de Risco de Enchentes

Projeto da disciplina Introdução à Engenharia da Computação (IC/UFAL), 2026.2.

Uma maquete de rio com Arduino Uno: um sensor ultrassônico mede o nível da água, um sensor de chuva mede a intensidade da chuva e um gradiente de 6 LEDs, com buzzer, mostra o risco de enchente.

- Circuito no Tinkercad: https://www.tinkercad.com/things/3wevalXI1oR (lá o potenciômetro faz o papel do sensor de chuva)
- Licença: [MIT](LICENSE)

## Equipe

- Filipe Sena Oliveira
- Hendryk de Oliveira Costa
- Arthur Cauã Ribeiro Alves
- Artur Almeida
- Kalyl Vinicius de Lima Peixoto
- Cristian Rafael de Souza Freitas

## Estado do projeto

| Item | Situação |
|---|---|
| 6 LEDs (D7 a D2) | testado na protoboard |
| Buzzer (D8) | testado na protoboard |
| HC-SR04 (D9/D10) | testado na protoboard |
| Sensor de chuva YL-83 (A0) | testado e calibrado (`CHUVA_ADC_MOLHADO = 250`) |
| Gradiente completo, faixas 1 a 6 | testado na protoboard |
| Reservatório real | **falta medir** e ajustar `DISTANCIA_SENSOR_FUNDO_CM`, `ALTURA_MAXIMA_AGUA_CM`, `COMPRIMENTO_CM` e `LARGURA_CM` |

## O que é

Um reservatório em forma de paralelepípedo simula o rio. O sensor ultrassônico HC-SR04 fica preso no topo, apontado para baixo, e o sensor de chuva YL-83 (FC-37) fica ao lado.

O Arduino Uno combina o **nível da água** e a **intensidade da chuva** em um índice de risco de 0 a 100% e mostra o resultado em um gradiente de 6 LEDs:

| Faixa | LED | Índice | Situação |
|---|---|---|---|
| 1 | verde | 0–19 | normal |
| 2 | verde | 20–39 | normal, subindo |
| 3 | amarelo | 40–59 | atenção |
| 4 | laranja | 60–74 | alerta |
| 5 | vermelho | 75–89 | perigo |
| 6 | vermelho piscando + buzzer | 90–100 | transbordo |

```
índice = nível_% + chuva_% × PESO_CHUVA   (limitado a 100)
```

Com `PESO_CHUVA = 0.30`, uma chuva forte soma até 30 pontos. Assim, o mesmo nível de água acende um LED mais alto quando está chovendo, como num rio que ainda vai receber a água da chuva.

## Arquivos

- `medidor_enchentes/medidor_enchentes.ino`: código principal do Arduino. Abra essa pasta na Arduino IDE. Ele também aceita os comandos de teste da tabela abaixo (a aba Saúde do painel usa esses comandos) e o modo de simulação da aba Simulação (veja "Saída serial").
- `teste_hardware/teste_hardware.ino`: sketch para conferir a montagem antes do código principal. Ao ligar, acende os LEDs um por um (D7 a D2), bipa o buzzer e passa a mostrar a distância do HC-SR04 e o valor bruto do sensor de chuva a cada segundo. Comandos pelo Monitor Serial (9600 baud), os mesmos do `medidor_enchentes`:

  | Comando | O que faz |
  |---|---|
  | `1` a `6` | acende só aquele LED (1 = D7, 6 = D2) |
  | `l` | repete a sequência dos LEDs |
  | `a` | acende todos os LEDs (de novo para apagar) |
  | `b` | bipa o buzzer |
  | `r` | mostra uma leitura na hora |
  | `u` | diagnóstico do ultrassônico (fios do TRIG e do ECHO) |
  | `d` | diagnóstico elétrico dos LEDs (pull-up interno) |
  | `h` | ajuda |

## Ligações

| Componente | Pino do componente | Arduino Uno |
|---|---|---|
| HC-SR04 | VCC / GND | 5V / GND |
| HC-SR04 | TRIG | D9 |
| HC-SR04 | ECHO | D10 |
| Sensor de chuva YL-83 (módulo) | VCC / GND | 5V / GND |
| Sensor de chuva YL-83 (módulo) | AO | A0 (o pino DO não é usado) |
| Buzzer ativo | + / − | D8 / GND |
| LED 1 verde | anodo, via resistor de 330 Ω | D7 |
| LED 2 verde | anodo, via resistor de 330 Ω | D6 |
| LED 3 amarelo | anodo, via resistor de 330 Ω | D5 |
| LED 4 laranja | anodo, via resistor de 330 Ω | D4 |
| LED 5 vermelho | anodo, via resistor de 330 Ω | D3 |
| LED 6 vermelho (pisca) | anodo, via resistor de 330 Ω | D2 |

O catodo (perna curta) de cada LED vai ao GND. A alimentação vem da fonte de 9 V / 1 A no plug P4 do Arduino ou do cabo USB do notebook.

## Configuração

Todas as variáveis que vocês podem mudar estão no topo do `.ino`, no bloco `CONFIGURACAO`:

| Variável | Padrão | Para que serve |
|---|---|---|
| `DISTANCIA_SENSOR_FUNDO_CM` | 25 | distância do sensor até o fundo com o reservatório vazio |
| `ALTURA_MAXIMA_AGUA_CM` | 20 | altura da água que conta como 100% (transbordo) |
| `COMPRIMENTO_CM`, `LARGURA_CM` | 30, 20 | medidas internas, só para calcular o volume em litros |
| `CHUVA_ADC_SECO`, `CHUVA_ADC_MOLHADO` | 1023, 250 | calibração do sensor de chuva (ver abaixo) |
| `PESO_CHUVA` | 0.30 | quanto a chuva pesa no índice |
| `CHUVA_MINIMA_PCT` | 10 | abaixo disso conta como "sem chuva" |
| `LIMIAR_LED[]` | 0, 20, 40, 60, 75, 90 | índice em que cada LED acende |
| `HISTERESE_PCT` | 3 | evita o LED ficar trocando na fronteira entre duas faixas |
| `MODO_BARRA` | false | `true` acende todos os LEDs até a faixa atual |
| `BUZZER_ATIVO` | true | liga ou desliga o buzzer na última faixa |
| `PISCA_MS` | 300 | velocidade do pisca na última faixa |
| `N_LEITURAS`, `ALFA` | 9, 0.4 | filtro do ultrassônico (mediana + média móvel) contra as ondulações da água |
| `MOSTRAR_BRUTO` | false | mostra a distância e a leitura do ADC no Monitor Serial |

Deixem pelo menos 3 cm entre o nível máximo da água e o sensor, porque o HC-SR04 não mede abaixo de uns 2 cm.

### Calibrando o sensor de chuva

O valor atual, `CHUVA_ADC_MOLHADO = 250`, foi medido na nossa placa (seca ≈ 1020, molhada entre 135 e 330). Para recalibrar:

1. Coloquem `MOSTRAR_BRUTO = true` e abram o Monitor Serial (9600).
2. Com a placa seca, anotem o valor de `adc=` e coloquem em `CHUVA_ADC_SECO`.
3. Molhem a placa inteira, anotem o valor e coloquem em `CHUVA_ADC_MOLHADO`.
4. Voltem `MOSTRAR_BRUTO` para `false`.

A placa deve ficar inclinada, para a água escorrer depois da chuva.

## Saída serial

A cada segundo o Arduino envia, a 9600 baud:

```
DADOS;nivel_cm;nivel_pct;volume_l;chuva_pct;indice;faixa
DADOS;19.2;96;11.50;87;100;6
```

No boot vêm antes as linhas `Medidor de enchentes pronto.` e o cabeçalho. Com `MOSTRAR_BRUTO = true`, a linha ganha texto extra depois da faixa. Com `MOSTRAR_LEITURA_BRUTA = true` (o padrão), cada `DADOS` vem seguida de uma linha `dist=131.6cm  chuva_adc=998` com os sensores brutos, para a aba Saúde. O notebook lê essas linhas pela USB para mostrar os dados no painel.

O sketch também lê a serial:

- os comandos de uma letra da tabela do `teste_hardware` (`l`, `1`–`6`, `a`, `d`, `u`, `b`, `r`, `h`), com as mesmas respostas. Durante um teste o loop pausa e volta sozinho, e o LED segurado pela aba Saúde volta a mostrar a faixa depois de 60 s;
- o modo de simulação, que a aba Simulação usa para a maquete seguir um cenário: a linha `S<nivel_pct>,<chuva_pct>` (por exemplo `S75,40`) troca os sensores por esses valores, com o mesmo índice, histerese, LEDs, pisca e buzzer; `S*,<chuva_pct>` simula o HC-SR04 sem eco (o nível fica congelado); `S-` volta aos sensores. Se nenhuma linha `S` chegar por 3 s, a placa volta sozinha aos sensores. As mensagens desse modo começam com `SIM:`.

## Painel

Um painel web mostra as leituras do Arduino num projetor: o nível do rio, o índice de risco com a faixa e a intensidade da chuva, sobre um céu que muda com a faixa. Ele recebe as linhas `DADOS` pela USB.

O painel fica em [`dashboard/`](dashboard/): a interface em Next.js e o backend em Python (FastAPI e pyserial), que lê a porta serial, manda os alertas por email e roda o assistente da aba IA. Para rodar, com Node.js 22+ e Python 3.10+:

```bash
cd dashboard
npm install
npm run backend:setup
npm run dev:all
```

Ou, com Docker, da raiz do repositório (sobe o backend e o painel em containers, com o Arduino simulado):

```bash
docker compose up --build
```

O passo a passo completo está no [README do painel](dashboard/README.md).

<p align="center">
  <img src="docs/img/dashboard-faixa-1-normal.png" alt="Painel na faixa 1, normal: rio baixo, sol e anel verde" width="900">
  <br><sub>Faixa 1 · normal</sub>
</p>

<p align="center">
  <img src="docs/img/dashboard-faixa-4-alerta.png" alt="Painel na faixa 4, alerta: rio na metade, chuva moderada e anel laranja" width="900">
  <br><sub>Faixa 4 · alerta</sub>
</p>

<p align="center">
  <img src="docs/img/dashboard-faixa-6-transbordo.png" alt="Painel na faixa 6, transbordo: rio perto da casa, tempestade e anel vermelho" width="900">
  <br><sub>Faixa 6 · transbordo</sub>
</p>

## Licença

MIT. Veja [LICENSE](LICENSE).
