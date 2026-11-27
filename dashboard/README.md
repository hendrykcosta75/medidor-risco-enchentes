# Dashboard do medidor de enchente

Painel em Next.js (App Router, TypeScript, Tailwind) para mostrar o medidor num projetor 1920×1080: o rio à esquerda, o risco no centro e a chuva à direita.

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

## Organização

- `lib/protocolo.ts`: parser e formato da linha `DADOS;...`.
- `lib/faixas.ts`: faixas, cores, nomes da chuva e a mesma histerese do sketch.
- `lib/fontes/`: a interface `FonteSensor` e a `FonteSimulada`. Na fase 2 entra a fonte do WebSocket do `bridge/` com a mesma interface.
- `hooks/useSensorStream.ts`: devolve `{ leitura, status, ultimaAtualizacao }`, com status `conectando`, `ao vivo`, `sem dados` ou `desconectado`.
- `components/`: título com água, cards do rio, do risco e da chuva, alertas, tela de abertura e controle de demo.

Com `prefers-reduced-motion`, as ondas param, a chuva diminui e os alertas deixam de piscar.
