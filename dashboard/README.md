# Dashboard do medidor de enchente

Painel em Next.js (App Router, TypeScript, Tailwind) para mostrar o medidor num projetor 1920×1080: o rio à esquerda, o risco no centro e a chuva à direita, em cartões brancos sobre um céu que muda com a faixa (limpo nas faixas 1–2, nublado nas 3–4, tempestade nas 5–6). Fundo claro aparece melhor em projetor numa sala iluminada.

**Fase 1 (esta):** só o design. Os dados vêm de uma fonte simulada no navegador, no mesmo formato da linha serial do Arduino (`DADOS;nivel_cm;nivel_pct;volume_l;chuva_pct;indice;faixa`). Ainda não há ligação com o Uno.

## Como rodar

```bash
cd dashboard
npm install
npm run dev
```

Abra http://localhost:3000. A tela de abertura fica até a primeira leitura (~2 s, como o Uno reiniciando) e depois mostra o painel.

## Controle de demo

O botão `demo`, no canto de baixo à direita, abre um painel para forçar cada situação. Também dá para usar o teclado:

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

Em http://localhost:3000/saude ficam os testes da montagem: acender cada LED, a sequência D7 → D2, acender e apagar todos, o diagnóstico elétrico dos LEDs, o bipe do buzzer, a distância do HC-SR04 com o gráfico dos últimos 60 s, o diagnóstico da fiação do TRIG e do ECHO, a leitura bruta do sensor de chuva com os pontos de calibração e um monitor serial para mandar comandos à mão.

Cada botão manda o mesmo comando de um caractere do Monitor Serial (`1`–`6`, `l`, `a`, `d`, `b`, `r`, `u`, `h`), então o Uno precisa estar com o sketch `teste_hardware` gravado. Na fase 1 quem responde é um simulador (`lib/hardware/simulado.ts`) que imita as mesmas linhas do sketch.

## Organização

- `lib/protocolo.ts`: parser e formato da linha `DADOS;...`.
- `lib/faixas.ts`: faixas, cores, nomes da chuva e a mesma histerese do sketch.
- `lib/fontes/`: a interface `FonteSensor` e a `FonteSimulada`. Na fase 2 entra a fonte do WebSocket do `bridge/` com a mesma interface.
- `hooks/useSensorStream.ts`: devolve `{ leitura, status, ultimaAtualizacao }`, com status `conectando`, `ao vivo`, `sem dados` ou `desconectado`.
- `lib/hardware/`: comandos e parser das linhas do `teste_hardware`, a interface `FonteHardware` e o simulador.
- `hooks/useHardware.ts`: transforma as linhas do sketch no estado da aba Saúde e expõe `enviar(comando)`.
- `components/`: céu de fundo, título com água, cards do rio, do risco e da chuva, alertas, tela de abertura, controle de demo e os cards da aba Saúde.
- `public/icones/`: ícones 3D do Fluent Emoji (Microsoft, MIT); veja `public/icones/LICENCAS.md`.

Com `prefers-reduced-motion`, as ondas e as nuvens param, a chuva diminui, os ícones não flutuam e os alertas deixam de piscar.
