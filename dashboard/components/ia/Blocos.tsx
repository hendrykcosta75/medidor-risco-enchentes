"use client";

import { FAIXAS, fmt1 } from "@/lib/faixas";
import type { PontoGrafico, SaidaBloco } from "@/lib/ia/blocos";
import type { Faixa } from "@/lib/protocolo";

// Blocos que o agente põe na conversa (ferramenta mostrar_bloco) e os cartões
// das ferramentas de dados. Tudo com a mesma moldura discreta: fundo branco
// translúcido, cantos de 18 px, sem sombra pesada.

const LIMIARES = [0, 20, 40, 60, 75, 90, 100];
const corFaixa = (f?: number) => (f && f >= 1 && f <= 6 ? FAIXAS[f as Faixa] : null);

export function Moldura({ titulo, children, rodape }: { titulo?: React.ReactNode; children: React.ReactNode; rodape?: React.ReactNode }) {
  return (
    <div className="my-3 overflow-hidden rounded-[16px] border border-borda bg-texto/[0.025]">
      {titulo && <p className="px-4 pt-3 text-[12px] font-medium uppercase tracking-[0.06em] text-texto-3">{titulo}</p>}
      <div className="px-4 py-3">{children}</div>
      {rodape && <div className="border-t border-borda px-4 py-2 text-[12px] text-texto-3">{rodape}</div>}
    </div>
  );
}

/** Régua das 6 faixas, com a atual destacada e um marcador no índice. */
export function Regua({ destacar, indice }: { destacar?: number; indice?: number }) {
  return (
    <div>
      <div className="relative flex h-2.5 gap-[3px]">
        {[1, 2, 3, 4, 5, 6].map((f) => {
          const larg = LIMIARES[f] - LIMIARES[f - 1];
          const ativa = destacar === f;
          return (
            <span
              key={f}
              className="h-full rounded-full transition-opacity"
              style={{ width: `${larg}%`, background: FAIXAS[f as Faixa].cor, opacity: destacar && !ativa ? 0.28 : 1 }}
            />
          );
        })}
        {indice !== undefined && (
          <span className="absolute -top-1 h-[18px] w-[3px] -translate-x-1/2 rounded-full bg-texto ring-2 ring-white" style={{ left: `${Math.min(100, Math.max(0, indice))}%` }} />
        )}
      </div>
      <div className="mt-2 grid grid-cols-6 gap-[3px] text-[11px] leading-tight text-texto-3">
        {[1, 2, 3, 4, 5, 6].map((f) => (
          <span key={f} className={destacar === f ? "font-medium" : ""} style={destacar === f ? { color: FAIXAS[f as Faixa].corTexto } : undefined}>
            {f} · {FAIXAS[f as Faixa].nome}
            <span className="block font-mono text-texto-3/80">{LIMIARES[f - 1]}+</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Linha do tempo pequena, colorida pela faixa de cada leitura. */
export function Grafico({ pontos, unidade, altura = 88 }: { pontos: PontoGrafico[]; unidade: string; altura?: number }) {
  if (pontos.length < 2) return <p className="text-[13px] text-texto-3">Sem leituras suficientes para o gráfico.</p>;
  const W = 600;
  const max = Math.max(...pontos.map((p) => p.valor), unidade === "%" ? 100 : 20);
  const t0 = Math.max(...pontos.map((p) => p.haS));
  const x = (p: PontoGrafico) => ((t0 - p.haS) / Math.max(1, t0)) * W;
  const y = (v: number) => altura - 4 - (v / max) * (altura - 14) + 0;
  const ult = pontos.at(-1)!;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${altura}`} preserveAspectRatio="none" className="h-[88px] w-full overflow-visible" role="img" aria-label="Gráfico">
        {/* limiares das faixas (em %), para o índice ter referência */}
        {unidade === "%" &&
          [20, 40, 60, 75, 90].map((v) => (
            <line key={v} x1={0} x2={W} y1={y(v)} y2={y(v)} stroke="rgb(15 37 64 / 0.08)" strokeWidth={1} vectorEffect="non-scaling-stroke" strokeDasharray="3 4" />
          ))}
        {pontos.slice(1).map((p, i) => (
          <line
            key={i}
            x1={x(pontos[i])}
            y1={y(pontos[i].valor)}
            x2={x(p)}
            y2={y(p.valor)}
            stroke={corFaixa(p.faixa)?.cor ?? "#52678A"}
            strokeWidth={2.5}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-texto-3 tabular">
        <span>há {t0} s</span>
        <span>
          agora: <span className="font-medium text-texto">{unidade === "cm" ? fmt1(ult.valor) : ult.valor} {unidade}</span>
        </span>
      </div>
    </div>
  );
}

const TOM = {
  info: { fundo: "bg-[#EFF6FF]/80", barra: "bg-[#2F86E8]", texto: "text-[#1E3A8A]" },
  ok: { fundo: "bg-[#ECFDF5]/80", barra: "bg-[#10B981]", texto: "text-[#065F46]" },
  alerta: { fundo: "bg-[#FFF7ED]/85", barra: "bg-[#F97316]", texto: "text-[#9A3412]" },
  erro: { fundo: "bg-[#FEF2F2]/85", barra: "bg-[#DC2626]", texto: "text-[#991B1B]" },
} as const;

export function Bloco({ bloco, aoPerguntar }: { bloco: SaidaBloco; aoPerguntar(q: string): void }) {
  switch (bloco.tipo) {
    case "metricas":
      return (
        <Moldura titulo={bloco.titulo}>
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-x-6 gap-y-3">
            {bloco.itens.map((it, i) => (
              <div key={i}>
                <dt className="text-[12px] text-texto-3">{it.rotulo}</dt>
                <dd className="mt-0.5 text-[22px] font-medium leading-tight tabular" style={{ color: corFaixa(it.faixa)?.corTexto ?? "#0F2540" }}>
                  {it.valor}
                  {it.unidade && <span className="ml-1 text-[13px] font-normal text-texto-3">{it.unidade}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </Moldura>
      );
    case "faixas":
      return (
        <Moldura titulo="Faixas de risco">
          <Regua destacar={bloco.destacar} indice={bloco.indice} />
        </Moldura>
      );
    case "grafico":
      return (
        <Moldura titulo={bloco.titulo ?? (bloco.serie === "nivel" ? "Nível do rio" : bloco.serie === "chuva" ? "Chuva" : "Índice de risco")}>
          {"pontos" in bloco ? <Grafico pontos={bloco.pontos} unidade={bloco.unidade} /> : null}
        </Moldura>
      );
    case "passos":
      return (
        <Moldura titulo={bloco.titulo}>
          <ol className="space-y-2">
            {bloco.passos.map((p, i) => (
              <li key={i} className="flex gap-3 text-[14px] leading-relaxed text-texto-2">
                <span className="mt-[1px] flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-texto/[0.07] font-mono text-[11px] text-texto">{i + 1}</span>
                <span>{p}</span>
              </li>
            ))}
          </ol>
        </Moldura>
      );
    case "aviso": {
      const t = TOM[bloco.tom];
      return (
        <div className={`my-3 flex gap-3 rounded-[18px] px-4 py-3 ${t.fundo}`} role={bloco.tom === "erro" || bloco.tom === "alerta" ? "alert" : "note"}>
          <span className={`w-1 shrink-0 rounded-full ${t.barra}`} aria-hidden />
          <div className={t.texto}>
            <p className="text-[14px] font-medium">{bloco.titulo}</p>
            <p className="mt-0.5 text-[13.5px] leading-relaxed opacity-90">{bloco.texto}</p>
          </div>
        </div>
      );
    }
    case "tabela":
      return (
        <Moldura titulo={bloco.titulo}>
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr>
                  {bloco.colunas.map((c, i) => (
                    <th key={i} className="border-b border-borda-forte px-2 py-1.5 text-left font-medium text-texto">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bloco.linhas.map((l, i) => (
                  <tr key={i}>
                    {l.map((c, j) => (
                      <td key={j} className="border-b border-borda px-2 py-1.5 text-texto-2">{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Moldura>
      );
    case "acoes":
      return (
        <div className="my-3 flex flex-wrap gap-2">
          {bloco.acoes.map((a, i) => (
            <button
              key={i}
              type="button"
              onClick={() => aoPerguntar(a.pergunta)}
              className="rounded-full border border-borda-forte bg-white px-3.5 py-1.5 text-[13px] text-texto transition-colors hover:bg-texto/[0.04]"
            >
              {a.rotulo}
            </button>
          ))}
        </div>
      );
  }
}
