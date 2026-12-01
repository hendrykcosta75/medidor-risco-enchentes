# Dashboard do medidor de enchente

Painel em Next.js (App Router, TypeScript, Tailwind) para mostrar o medidor num projetor 1920×1080: o rio à esquerda, o risco no centro e a chuva à direita, em cartões brancos sobre um céu que muda com a faixa (limpo nas faixas 1–2, nublado nas 3–4, tempestade nas 5–6). Fundo claro aparece melhor em projetor numa sala iluminada.

O Next.js só faz a interface. O backend é Python, em `backend/` (FastAPI + uvicorn em `127.0.0.1:8787`): ele lê a porta serial do Uno com pyserial (9600 baud), repassa cada linha ao navegador por WebSocket (`ws://127.0.0.1:8787`) e leva de volta os comandos da aba Saúde. Também ficam nele os cenários da aba Simulação, os alertas por email e o agente da aba IA. O Next repassa `/api/*` para o backend (`next.config.ts`), então o navegador só fala com a própria origem.

```
Uno ──USB serial──▶ backend/ (Python: pyserial, FastAPI) ──WebSocket e /api──▶ painel (Next.js)
```

O backend era um bridge em Node com o `serialport`, que no macOS entregava as linhas atrasadas e amontoadas, com buracos de 8 a 30 s. Com o pyserial, 10 min de leitura deram zero intervalos acima de 3 s.

## Como rodar

```bash
cd dashboard
npm install
npm run backend:setup  # uma vez: cria .venv e instala o backend/requirements.txt (precisa do Python 3.10+)
npm run dev:all
```

Abra http://localhost:3000. O `dev:all` sobe o backend e o painel juntos; `Ctrl+C` para os dois. O backend acha a porta do Uno sozinho e, se o cabo soltar, volta a procurar a cada 2 s. A tela de abertura fica até a primeira linha `DADOS` e diz o que está faltando (backend desligado, Uno não encontrado, outro sketch gravado). O `backend:setup` usa o [uv](https://docs.astral.sh/uv/) se ele estiver instalado e o `venv` + `pip` do Python se não. O backend roda com o Python da `.venv`; sem ela, tenta o `python3` (`py -3` no Windows), e `PYTHON=...` força outro. O backend sozinho: `npm run backend` (ou `npm run backend:mock`); os testes: `npm run test:backend`.

Antes, gravem no Uno o sketch certo:

- **Painel, Saúde e Simulação:** `medidor_enchentes`, que manda `DADOS;nivel_cm;nivel_pct;volume_l;chuva_pct;indice;faixa` uma vez por segundo, responde aos comandos de teste da aba Saúde e segue os cenários da aba Simulação.
- O `teste_hardware` continua servindo para conferir a montagem antes, e a aba Saúde também funciona com ele.

Feche o Monitor Serial da Arduino IDE antes: só um programa por vez abre a porta.

### Sem o Arduino

O modo simulado não abre a porta serial, mas também roda no backend Python (rode o `backend:setup` uma vez).

| Comando | O que faz |
|---|---|
| `npm run dev:mock` | backend simulando o `medidor_enchentes` + painel (funciona no Windows também) |
| `MOCK=1 npm run dev:all` | o mesmo, no macOS e no Linux |
| `MOCK=teste npm run dev:all` | backend simulando o `teste_hardware`, para a aba Saúde |
| http://localhost:3000/?simulada | nem precisa do backend: a simulação roda no navegador e tem o controle de demo abaixo |

### Escolher a porta à mão

Se o backend não achar a placa sozinho (clone com chip diferente, duas placas ligadas), passe a porta:

```bash
PORTA=/dev/ttyACM0 npm run dev:all          # Linux
PORTA=/dev/cu.usbmodem101 npm run dev:all   # macOS
```

No Windows (PowerShell):

```powershell
$env:PORTA="COM3"; npm run dev:all
```

**Como descobrir a porta:**

- **Windows:** Gerenciador de Dispositivos → *Portas (COM e LPT)* → "Arduino Uno (COM3)" ou "USB-SERIAL CH340 (COM4)". Também aparece em *Ferramentas → Porta* na Arduino IDE.
- **Linux:** `ls /dev/ttyACM* /dev/ttyUSB*` (o Uno original é `ttyACM0`; clones com CH340 viram `ttyUSB0`). Se der "permission denied", entre no grupo da porta: `sudo usermod -aG dialout $USER` e saia e entre de novo na sessão.
- **macOS:** `ls /dev/cu.usbmodem* /dev/cu.usbserial*`.

Outras variáveis do backend: `BAUD` (padrão 9600), `WS_PORTA` (padrão 8787). Se mudar a `WS_PORTA`, rode o `dev:all` com ela no ambiente (o Next usa a mesma porta para o `/api`), ou abra a página com `?bridge=NOVA_PORTA` para o WebSocket (por exemplo, para testar um segundo backend sem derrubar o primeiro).

### Para a apresentação

`npm run build` e depois `npm run start:all` sobem a versão otimizada do painel com o backend. Abra em tela cheia (F11) no projetor.

### Com Docker

O `docker-compose.yml` na raiz do repositório sobe o backend e o painel em dois containers, na mesma rede (`medidor`). Da raiz:

```bash
docker compose up --build
```

Abra http://localhost:3000. Por padrão o backend roda simulado (`MOCK=1`), porque o Docker Desktop do macOS e do Windows não repassa a USB para os containers. Lá, para usar o Uno de verdade, rode o backend fora do Docker (`npm run dev:all`).

No Linux dá para ligar o Uno ao container:

```bash
PORTA_HOST=/dev/ttyACM0 docker compose -f docker-compose.yml -f docker-compose.serial.yml up --build
```

| Variável | Padrão | Para que serve |
|---|---|---|
| `PAINEL_PORTA` | 3000 | porta do painel no computador |
| `BACKEND_PORTA` | 8787 | porta do backend no computador; o navegador abre o WebSocket nela |
| `MOCK` | 1 | `1` simula o medidor, `teste` simula o `teste_hardware` |
| `PORTA_HOST` | /dev/ttyACM0 | porta do Uno no Linux (só com o `docker-compose.serial.yml`) |

Se a 8787 estiver ocupada: `BACKEND_PORTA=8790 docker compose up --build`. A porta entra no build do painel, então o `--build` é necessário depois de trocá-la.

Como as peças se falam:

- o painel repassa `/api/*` para `http://backend:8787`, pela rede do compose;
- o WebSocket do Arduino vai direto do navegador para `127.0.0.1:BACKEND_PORTA`, a porta publicada do backend;
- o backend lê as chaves da IA e o SMTP de `dashboard/.env.local`, se existir, e guarda os emails dos alertas em `dashboard/data/`, montada como volume. Nenhum dos dois entra nas imagens.

## Controle de demo

Só com `?simulada` na URL. O botão `demo`, no canto de baixo à direita, abre um painel para forçar cada situação. Também dá para usar o teclado:

| Tecla | O que faz |
|---|---|
| `1` a `6` | força a faixa (1 normal … 6 transbordo) |
| `0` | volta à simulação automática (rio subindo e descendo, rajadas de chuva) |
| `S` | para as leituras; depois de 5 s aparece "sem dados do Arduino" |
| `X` | simula o cabo USB solto ("desconectado") |
| `D` | abre e fecha o painel de demo |
| `H` | esconde o botão de demo de vez (H de novo traz de volta) |

`http://localhost:3000/?carregando` deixa a tela de abertura parada, para conferir a animação.

## Aba Saúde

Em http://localhost:3000/saude ficam os testes da montagem: acender cada LED, a sequência D7 → D2, acender e apagar todos, o diagnóstico elétrico dos LEDs, o bipe do buzzer, a distância do HC-SR04 com o gráfico dos últimos 60 s, o diagnóstico da fiação do TRIG e do ECHO, a leitura bruta do sensor de chuva com os pontos de calibração e um monitor serial com as linhas que chegam.

Cada controle manda pelo backend o mesmo comando de um caractere do Monitor Serial (`1`–`6`, `l`, `a`, `d`, `b`, `r`, `u`, `h`), que o `medidor_enchentes` e o `teste_hardware` entendem igual. Com o `medidor_enchentes`, o loop pausa durante o teste e volta sozinho, a distância e a chuva vêm da linha `dist=...` que ele manda depois de cada `DADOS`, e um LED segurado volta a mostrar a faixa depois de 60 s. O interruptor de cada LED liga com `1`–`6` (o sketch acende só aquele LED) e desliga com `aa` (acende e apaga todos), porque o sketch não tem um comando para apagar um LED só. Com `/saude?simulada` quem responde é um simulador no navegador (`lib/hardware/simulado.ts`).

## Aba Esquema

Em http://localhost:3000/esquema fica o circuito montado, em 3D: o Uno, a protoboard com o trilho de GND dividido e o jumper, o HC-SR04 (D9/D10), o módulo e a placa de chuva (A0), o buzzer (D8) e os seis LEDs do D7 ao D2 com os resistores de 330 Ω. A figura se monta ao abrir a aba. Arrastem para girar. Ao lado fica a tabela das ligações: passar o mouse numa linha destaca a peça na figura (com o nome dela) e esmaece o resto. Clicar numa linha ou numa peça abre a ficha da peça, com o botão **Aproximar**. Os LEDs da figura seguem a faixa que está chegando (do Arduino ou de um cenário), e o LED 6 pisca com o buzzer na faixa 6. Pelos botões da figura dá para acender uma faixa à mão e trocar a alimentação entre USB e fonte 9 V no P4.

A figura é uma página à parte (`public/esquema/circuito.html`) feita com o [Colorfigures](https://april-zhu.com/colorfigures) (MIT). A fonte e o jeito de gerar de novo estão em `esquema/README.md`.

## Aba Simulação

Em http://localhost:3000/simulacao ficam sete cenários prontos para testar o painel sem o Arduino:

| Cenário | O que testa |
|---|---|
| Seco e normal | faixa 1; gotas abaixo de 10% contam como zero |
| Chuva fraca subindo | faixas 1 → 2 → 3 |
| Chuva forte, nível médio | a chuva (peso 0,30) empurra a faixa de 3 para 5 sem o rio subir |
| Enchente rápida | sobe até a faixa 6, com o alarme |
| Escoamento depois da chuva | desce de 6 até 1, passo a passo |
| Fronteira entre faixas | histerese de 3 no limiar 40 |
| Sensor sem eco e leitura perdida | nível congelado sem eco; 8 s sem linhas mostram "sem dados" |

Cada cartão mostra a prévia do índice e das faixas. **Tocar** funciona nos dois modos:

- **Arduino de verdade (`npm run dev:all`):** a maquete segue o cenário. A cada segundo o backend manda à placa uma linha `S<nivel_pct>,<chuva_pct>` com o passo (`backend/cenario_real.py`), a placa troca os sensores por esses valores e os LEDs, o pisca e o buzzer reagem; as linhas `DADOS` que aparecem são as da placa. No cenário sem eco, o backend manda `S*,<chuva>` (nível congelado) e descarta as linhas dos segundos "perdidos". As leituras do cenário contam como simuladas: os alertas por email só saem com o interruptor **Disparar com dados simulados** ligado. **Voltar aos sensores** manda `S-`; se o backend parar, a placa volta sozinha depois de 3 s.
- **Backend simulado (`npm run dev:mock`):** o backend manda as linhas `DADOS` do cenário, uma por segundo, no lugar do rio automático.

Todo painel aberto recebe. No fim, o último estado fica parado até voltar ao automático. As linhas e a prévia saem de `backend/firmware.py` (pela rota `/api/cenarios`), que repete o `loop()` do sketch (filtro do ultrassônico, arredondamentos, corte da chuva abaixo de 10%, índice = nível% + chuva% × 0,30 limitado a 100, limiares 0/20/40/60/75/90 e histerese de 3).

## Aba IA

Em http://localhost:3000/ia fica um assistente que responde sobre o medidor em português. Ele usa ferramentas do próprio projeto:

| Ferramenta | O que faz |
|---|---|
| `ler_leitura_atual` | nível, chuva, índice, faixa e há quanto tempo chegou |
| `historico_recente` | as leituras dos últimos segundos, com mínimo, máximo, faixas e tendência |
| `verificar_saude` | backend respondendo, Arduino conectado ou simulado, linhas DADOS chegando, outro sketch gravado |
| `listar_cenarios` e `tocar_cenario` | os cenários da aba Simulação; com o Arduino real, a maquete segue o cenário |
| `explicar_projeto` | trechos do README e do bloco CONFIGURACAO do sketch (fórmula, faixas, pinagem, configuração, serial, calibração) |
| `mostrar_bloco` | põe um bloco de interface na conversa (veja abaixo) |

Ele não abre a porta serial, não grava o Arduino, não mexe em arquivos e não roda comandos.

**Chave:** o modelo roda pelo OpenRouter ou pela DeepSeek, com a chave de vocês. Copiem `.env.example` para `.env.local` (que não vai para o git), escolham `PROVEDOR_IA=openrouter` ou `deepseek`, preencham `OPENROUTER_API_KEY` ou `DEEPSEEK_API_KEY` e, se quiserem outro modelo, `MODELO_IA`. Reiniciem o `npm run dev:all`. A chave só é lida pelo backend (`backend/ia/modelo.py`) e nunca vai para o navegador. Sem chave, a aba explica como configurar e oferece um modo de teste com respostas simuladas, que chama as ferramentas de verdade.

As respostas são markdown (renderizado pelo [Streamdown](https://streamdown.ai), que lida com o texto ainda chegando) e cartões: a leitura, o histórico, a saúde e os cenários viram cartões sozinhos, e o agente pode pôr blocos de interface com a ferramenta `mostrar_bloco` (métricas, régua das faixas, gráfico com dados reais, passos, aviso, tabela e botões de continuação). O agente só escolhe o tipo e os dados, validados com pydantic em `backend/ia/blocos.py`; quem desenha é a aba (`components/ia/`).

O agente roda no backend (`backend/ia/`), com o SDK `openai` apontando para a API da DeepSeek ou do OpenRouter, e responde no protocolo de stream do [Vercel AI SDK](https://ai-sdk.dev), então a aba usa o `useChat` do `@ai-sdk/react` sem mudar nada.

## Alertas por email

O ícone de email no topo, no lugar do selo "bridge simulado", mostra quantos endereços recebem os alertas. Clicando, abre a lista para adicionar e remover endereços, o interruptor **Disparar com dados simulados** e o botão **Enviar email de teste**. A lista fica em `data/emails.json`, que o backend cria vazio se não existir e que não vai para o git (são emails pessoais). Endereços com formato inválido ou repetidos são recusados.

Quem envia é o backend (`backend/alertas.py`, com `smtplib`), que vê toda linha `DADOS` mesmo com o painel fechado:

- um email ao subir para a faixa 5 (perigo) e outro ao entrar na 6 (transbordo);
- a mesma faixa só repete depois de 10 minutos;
- um email de "voltou ao normal" quando o rio cai para a faixa 2 ou menos depois de um alerta;
- com dados simulados (o `npm run dev:mock` ou um cenário tocado na maquete), nada sai sozinho, a não ser que o interruptor esteja ligado (para a demonstração).

O email é em português, com HTML no estilo do painel (o céu, a logo do título e o índice grande na cor da faixa) e versão em texto. Ele vai pelo SMTP `100.86.104.12:25` (pela Tailscale), com o remetente `alerta@medidor.entelechy.com.br`. Os nomes das variáveis estão no `.env.example`, e `EMAIL_TRANSPORTE=json` não envia nada, só registra no terminal. Se o SMTP falhar, o erro aparece no painel de email e o backend continua.

## Organização

- `lib/protocolo.ts`: parser e formato da linha `DADOS;...`.
- `lib/faixas.ts`: faixas, cores, nomes da chuva e a mesma histerese do sketch.
- `backend/`: o backend Python. `app.py` (FastAPI: WebSocket e rotas `/api`), `hub.py` (estado e mensagens), `serial_io.py` (pyserial: procura o Uno e reconecta), `mock.py` (Arduino de mentira para `--mock` e `MOCK=teste`), `firmware.py` (o `loop()` do sketch em Python), `cenarios.py` (os cenários da aba Simulação), `cenario_real.py` (os cenários tocados na maquete pelas linhas `S`), `alertas.py` (os alertas por email), `ia/` (o agente da aba IA) e `tests/` (pytest da conta do firmware).
- `Dockerfile` e `backend/Dockerfile`: imagens do painel (Next.js standalone) e do backend; o `docker-compose.yml` fica na raiz do repositório.
- `scripts/`: `backend.mjs`, `backend-setup.mjs` e `backend-test.mjs`, que acham o Python da `.venv` para os scripts do npm.
- `lib/bridge/cliente.ts`: conexão do navegador com o WebSocket do backend, com reconexão.
- `lib/fontes/`: a interface `FonteSensor`, a `FonteWebSocket` (bridge) e a `FonteSimulada`.
- `hooks/useSensorStream.ts`: devolve `{ leitura, status, ultimaAtualizacao }`, com status `conectando`, `ao vivo`, `sem dados` ou `desconectado`.
- `lib/hardware/`: comandos e parser das linhas de teste (`medidor_enchentes` e `teste_hardware`), a interface `FonteHardware`, a `HardwareWebSocket` (bridge) e o simulador.
- `hooks/useHardware.ts`: transforma as linhas do sketch no estado da aba Saúde e expõe `enviar(comando)`.
- `lib/circuito.ts` e `esquema/`: ligações do circuito e a fonte da figura 3D.
- `lib/ia/blocos.ts`: os tipos dos blocos que a aba IA desenha.
- `hooks/useCenarios.ts`: aba Simulação; toca os cenários e acompanha as linhas `DADOS`.
- `components/`: céu de fundo, título com água, cards do rio, do risco e da chuva, alertas, tela de abertura, controle de demo e os cards da aba Saúde.
- `public/icones/`: ícones 3D do Fluent Emoji (Microsoft, MIT); veja `public/icones/LICENCAS.md`.

Com `prefers-reduced-motion`, as ondas e as nuvens param, a chuva diminui, os ícones não flutuam e os alertas deixam de piscar.
