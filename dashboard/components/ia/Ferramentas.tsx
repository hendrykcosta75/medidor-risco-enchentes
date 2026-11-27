"use client";

import { getToolName, type UIMessage } from "ai";
import { FAIXAS, fmt1 } from "@/lib/faixas";
import type { SaidaBloco } from "@/lib/ia/blocos";
import type { Faixa } from "@/lib/protocolo";
import { Bloco, Grafico, Moldura, Regua } from "./Blocos";

// Como cada chamada de ferramenta aparece na conversa: enquanto roda, uma
// linha discreta com brilho; quando termina, o resultado vira um cartão.

type ParteFerramenta = Extract<UIMessage["parts"][number], { toolCallId: string }>;
type Qualquer = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const RODANDO: Record<string, string> = {
  ler_leitura_atual: "Lendo a leitura atual",
  historico_recente: "Lendo o histórico",
  verificar_saude: "Verificando o Arduino e o bridge",
  listar_cenarios: "Listando os cenários",
  tocar_cenario: "Pedindo o cenário ao bridge",
  explicar_projeto: "Consultando o README",
  mostrar_bloco: "Montando o bloco",
};

function Rodando({ texto }: { texto: string }) {
  return <p className="texto-brilho my-2 w-fit text-[13px]">{texto}…</p>;
}

function Linha({ ok, rotulo, valor }: { ok: boolean | null; rotulo: string; valor: string }) {
  return (
    <div className="flex items-center gap-3 py-1.5 text-[13.5px]">
      <span
        aria-hidden
        className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-[11px] text-white ${ok === null ? "bg-texto-3/50" : ok ? "bg-[#10B981]" : "bg-[#DC2626]"}`}
      >
        {ok === null ? "–" : ok ? "✓" : "!"}
      </span>
      <span className="w-[92px] shrink-0 text-texto-3">{rotulo}</span>
      <span className="text-texto">{valor}</span>
    </div>
  );
}

function CartaoLeitura({ s }: { s: Qualquer }) {
  if (!s.leitura) return <Moldura titulo="Leitura atual">{s.aviso ?? "Sem leitura agora."}</Moldura>;
  const l = s.leitura;
  const f = FAIXAS[l.faixa as Faixa];
  return (
    <Moldura titulo="Leitura atual" rodape={`${s.origem} · há ${s.ha_segundos} s${s.status !== "ao vivo" ? " · leitura velha" : ""}`}>
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
        <div>
          <p className="flex items-baseline gap-1">
            <span className="text-[44px] font-medium leading-none tracking-tight text-texto tabular">{l.indice_pct}</span>
            <span className="text-[16px] text-texto-3">%</span>
          </p>
          <p className="mt-1 text-[13px] font-medium" style={{ color: f.corTexto }}>
            faixa {l.faixa} · {f.nome}
          </p>
        </div>
        <dl className="flex gap-6 pb-1 text-[13px]">
          <div>
            <dt className="text-texto-3">Nível</dt>
            <dd className="font-medium text-texto tabular">{fmt1(l.nivel_cm)} cm <span className="font-normal text-texto-3">({l.nivel_pct}%)</span></dd>
          </div>
          <div>
            <dt className="text-texto-3">Chuva</dt>
            <dd className="font-medium text-texto tabular">{l.chuva_pct}% <span className="font-normal text-texto-3">{l.chuva.toLowerCase()}</span></dd>
          </div>
        </dl>
      </div>
      <div className="mt-4">
        <Regua destacar={l.faixa} indice={l.indice_pct} />
      </div>
    </Moldura>
  );
}

function CartaoHistorico({ s }: { s: Qualquer }) {
  if (!s.resumo) return <Moldura titulo="Histórico">{s.aviso ?? "Sem leituras."}</Moldura>;
  const pontos = (s.leituras as Qualquer[]).map((x) => ({ haS: x.ha_s, valor: x.indice, faixa: x.faixa }));
  return (
    <Moldura
      titulo={`Índice nos últimos ${s.resumo.leituras} s`}
      rodape={`de ${s.resumo.indice_min}% a ${s.resumo.indice_max}% · faixas ${s.resumo.faixas_percorridas.join(" → ")} · nível ${s.resumo.tendencia}`}
    >
      <Grafico pontos={pontos} unidade="%" />
    </Moldura>
  );
}

function CartaoSaude({ s }: { s: Qualquer }) {
  const conectado = s.bridge === "respondendo";
  return (
    <Moldura titulo="Saúde do sistema" rodape={s.url}>
      <Linha ok={conectado} rotulo="Bridge" valor={conectado ? "respondendo" : "sem resposta"} />
      <Linha ok={conectado ? !/desconect|sem Arduino/.test(s.origem) : null} rotulo="Arduino" valor={s.origem} />
      <Linha
        ok={s.ultima_leitura_ha_s === null ? (conectado ? false : null) : s.ultima_leitura_ha_s <= 5}
        rotulo="Dados"
        valor={s.ultima_leitura_ha_s === null ? "nenhuma linha DADOS" : `última leitura há ${s.ultima_leitura_ha_s} s`}
      />
      {s.problemas?.length > 0 && (
        <ul className="mt-2 space-y-1 border-t border-borda pt-2 text-[13px] text-[#991B1B]">
          {s.problemas.map((p: string, i: number) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      )}
    </Moldura>
  );
}

function CartaoCenarios({ s, aoPerguntar }: { s: Qualquer[]; aoPerguntar(q: string): void }) {
  return (
    <Moldura titulo="Cenários">
      <ul className="-my-1 divide-y divide-borda">
        {s.map((c) => (
          <li key={c.id} className="flex items-center gap-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="text-[14px] text-texto">{c.titulo}</p>
              <p className="mt-0.5 flex items-center gap-1 text-[12px] text-texto-3">
                {c.duracao_s} s · faixas
                {(c.faixas as number[]).map((f, i) => (
                  <span key={i} className="font-mono font-medium" style={{ color: FAIXAS[f as Faixa].corTexto }}>
                    {i > 0 ? "→" : ""}
                    {f}
                  </span>
                ))}
              </p>
            </div>
            <button
              type="button"
              onClick={() => aoPerguntar(`Toca o cenário "${c.titulo}"`)}
              className="shrink-0 rounded-full border border-borda-forte px-3 py-1 text-[12px] text-texto transition-colors hover:bg-white"
            >
              Tocar
            </button>
          </li>
        ))}
      </ul>
    </Moldura>
  );
}

function CartaoCenario({ s }: { s: Qualquer }) {
  if (!s.ok)
    return (
      <div className="my-3 rounded-[18px] bg-[#FFF7ED]/85 px-4 py-3 text-[13.5px] text-[#9A3412]">
        <p className="font-medium">Cenário não tocou</p>
        <p className="mt-0.5 opacity-90">{s.motivo}</p>
      </div>
    );
  if (typeof s.cenario === "string") return <p className="my-2 text-[13px] text-texto-3">De volta ao rio automático.</p>;
  return (
    <div className="my-3 flex items-center gap-3 rounded-[16px] border border-borda bg-texto/[0.025] px-4 py-3">
      <span className="relative flex h-2.5 w-2.5" aria-hidden>
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-60" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#10B981]" />
      </span>
      <p className="text-[14px] text-texto">
        Tocando <span className="font-medium">{s.cenario.titulo}</span>
        <span className="text-texto-3"> · {s.cenario.duracao_s} s no bridge simulado</span>
      </p>
    </div>
  );
}

export function ResultadoFerramenta({ parte, aoPerguntar }: { parte: ParteFerramenta; aoPerguntar(q: string): void }) {
  const nome = getToolName(parte);
  const p = parte as ParteFerramenta & { state: string; output?: unknown; input?: Qualquer; errorText?: string };
  if (p.state === "output-error") return <p className="my-2 text-[13px] text-[#B91C1C]">Falhou: {RODANDO[nome] ?? nome}.</p>;
  if (p.state !== "output-available") return <Rodando texto={RODANDO[nome] ?? "Trabalhando"} />;
  const s = p.output as Qualquer;
  switch (nome) {
    case "ler_leitura_atual":
      return <CartaoLeitura s={s} />;
    case "historico_recente":
      return <CartaoHistorico s={s} />;
    case "verificar_saude":
      return <CartaoSaude s={s} />;
    case "listar_cenarios":
      return <CartaoCenarios s={s as Qualquer[]} aoPerguntar={aoPerguntar} />;
    case "tocar_cenario":
      return <CartaoCenario s={s} />;
    case "mostrar_bloco":
      return <Bloco bloco={s as SaidaBloco} aoPerguntar={aoPerguntar} />;
    case "explicar_projeto":
      return (
        <p className="my-2 text-[12px] text-texto-3">
          Fonte: <span className="font-mono">{s.fonte}</span> · {s.topico}
        </p>
      );
    default:
      return null;
  }
}
