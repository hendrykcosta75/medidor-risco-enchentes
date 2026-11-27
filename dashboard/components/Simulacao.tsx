"use client";

import { memo, useEffect, useRef, useState } from "react";
import { FAIXAS, fmt1, nomeChuva } from "@/lib/faixas";
import type { EstadoCenario } from "@/lib/bridge/cliente";
import type { Faixa, Leitura } from "@/lib/protocolo";
import { Led } from "./Saude";

export interface PassoPrevia {
  linha: string | null;
  leitura: Leitura | null;
  nota: string | null;
  semEco: boolean;
  perdida: boolean;
}

export interface InfoCenario {
  id: string;
  titulo: string;
  resumo: string;
  testa: string[];
  previa: PassoPrevia[];
}

const LIMIARES = [20, 40, 60, 75, 90];
const FAIXAS_LISTA: Faixa[] = [1, 2, 3, 4, 5, 6];

// ---------- gráfico de um cenário ----------

/** Tamanho do elemento, para o gráfico desenhar no tamanho real (sem esticar o texto). */
function useTamanho<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [tam, setTam] = useState({ w: 400, h: 140 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (width > 0 && height > 0)
        setTam({ w: Math.round(width), h: Math.round(height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, tam] as const;
}

/**
 * Índice (linha grossa, na cor da faixa que o firmware escolheu) e nível
 * (tracejado) ao longo do cenário; o vão entre os dois é a chuva. Trechos sem
 * linha DADOS ficam em branco; sem eco, a linha fica pontilhada.
 */
function Grafico({
  previa,
  passo,
}: {
  previa: PassoPrevia[];
  passo: number | null;
}) {
  const [ref, { w, h }] = useTamanho<HTMLDivElement>();
  // margem para os números do eixo à esquerda e para a bolinha do marcador em cima
  const LARG = Math.max(40, w - 24);
  const ALT = Math.max(30, h - 12);
  const n = previa.length;
  const x = (i: number) => (i / Math.max(1, n - 1)) * LARG;
  const y = (v: number) => ALT - (v / 100) * ALT;

  const segmentos: React.ReactNode[] = [];
  const nivel: string[] = [];
  let caminhoNivel = "";
  previa.forEach((p, i) => {
    const l = p.leitura;
    if (!l || p.perdida) {
      if (caminhoNivel) nivel.push(caminhoNivel);
      caminhoNivel = "";
      return;
    }
    caminhoNivel += `${caminhoNivel ? "L" : "M"}${x(i).toFixed(1)} ${y(l.nivelPct).toFixed(1)}`;
    const ant = previa[i - 1];
    if (ant?.leitura && !ant.perdida) {
      segmentos.push(
        <line
          key={i}
          x1={x(i - 1)}
          y1={y(ant.leitura.indice)}
          x2={x(i)}
          y2={y(l.indice)}
          stroke={FAIXAS[l.faixa as Faixa].cor}
          strokeWidth={3}
          strokeLinecap="round"
          strokeDasharray={p.semEco ? "1 5" : undefined}
        />,
      );
    }
  });
  if (caminhoNivel) nivel.push(caminhoNivel);

  const notas = previa
    .map((p, i) => (p.nota ? { i, nota: p.nota } : null))
    .filter(Boolean) as { i: number; nota: string }[];
  const perdidas = previa
    .map((p, i) => (p.perdida ? i : -1))
    .filter((i) => i >= 0);

  return (
    <div ref={ref} className="h-full w-full">
      <svg
        viewBox={`-20 -8 ${w} ${h}`}
        width={w}
        height={h}
        className="block overflow-visible"
        role="img"
        aria-label="Índice ao longo do cenário"
      >
        {/* faixas de fundo */}
        {[0, ...LIMIARES].map((a, k) => {
          const b = [...LIMIARES, 100][k];
          return (
            <rect
              key={a}
              x={0}
              width={LARG}
              y={y(b)}
              height={y(a) - y(b)}
              fill={FAIXAS[(k + 1) as Faixa].cor}
              opacity={0.08}
            />
          );
        })}
        {LIMIARES.map((a) => (
          <g key={a}>
            <line
              x1={0}
              x2={LARG}
              y1={y(a)}
              y2={y(a)}
              stroke="rgb(15 37 64 / 0.1)"
              strokeWidth={1}
            />
            <text
              x={-4}
              y={y(a) + 3.5}
              textAnchor="end"
              className="fill-texto-3 font-mono"
              fontSize={9}
            >
              {a}
            </text>
          </g>
        ))}
        {perdidas.length > 0 && (
          <rect
            x={x(perdidas[0] - 0.5)}
            width={
              x(perdidas[perdidas.length - 1] + 0.5) - x(perdidas[0] - 0.5)
            }
            y={0}
            height={ALT}
            fill="rgb(15 37 64 / 0.06)"
          />
        )}
        {nivel.map((d, k) => (
          <path
            key={k}
            d={d}
            fill="none"
            stroke="#52678A"
            strokeOpacity={0.55}
            strokeWidth={1.4}
            strokeDasharray="4 3"
          />
        ))}
        {segmentos}
        {notas.map(({ i, nota }) => (
          <g key={i}>
            <line
              x1={x(i)}
              x2={x(i)}
              y1={ALT}
              y2={ALT - 6}
              stroke="#0F2540"
              strokeOpacity={0.5}
            />
            <title>{nota}</title>
          </g>
        ))}
        {passo !== null && (
          <g
            style={{ transition: "transform 900ms linear" }}
            transform={`translate(${x(Math.min(passo, n - 1))} 0)`}
          >
            <line y1={-4} y2={ALT} stroke="#0F2540" strokeWidth={1.5} />
            <circle cy={-4} r={3.5} fill="#0F2540" />
          </g>
        )}
      </svg>
    </div>
  );
}

// ---------- cartão de um cenário ----------

function faixasPercorridas(previa: PassoPrevia[]) {
  const seq: Faixa[] = [];
  for (const p of previa) {
    const f = p.leitura?.faixa as Faixa | undefined;
    if (f && seq[seq.length - 1] !== f) seq.push(f);
  }
  return seq;
}

interface PropsCartao {
  numero: number;
  info: InfoCenario;
  estado: EstadoCenario;
  podeTocar: boolean;
  motivo: string;
  tocar(id: string): void;
  parar(): void;
}

function CartaoCenarioBase({
  numero,
  info,
  estado,
  podeTocar,
  motivo,
  tocar,
  parar,
}: PropsCartao) {
  const meu = estado.id === info.id;
  const tocando = meu && estado.estado === "tocando";
  const fim = meu && estado.estado === "fim";
  const passo = meu ? (estado.passo ?? 0) : null;
  const caminho = faixasPercorridas(info.previa);

  return (
    <article
      className={`card flex min-h-0 flex-col overflow-hidden p-5 2xl:p-6 ${meu ? "ring-2 ring-texto/70" : ""}`}
      aria-label={info.titulo}
      aria-current={meu ? "true" : undefined}
    >
      <header className="flex items-baseline gap-3">
        <span className="font-mono text-[12px] text-texto-3 tabular">
          {String(numero).padStart(2, "0")}
        </span>
        <h2 className="text-[16px] font-medium leading-tight text-texto 2xl:text-[18px]">
          {info.titulo}
        </h2>
      </header>
      <p
        className="mt-2 line-clamp-3 text-[13px] leading-snug text-texto-2 2xl:text-[14px]"
        title={info.resumo}
      >
        {info.resumo}
      </p>

      {/* o gráfico fica com a altura que sobrar: em tela baixa ele encolhe e o botão continua dentro do cartão */}
      <div className="mt-3 min-h-[56px] flex-1">
        <Grafico previa={info.previa} passo={passo} />
      </div>
      <div className="shrink-0">
        <div className="mt-2 flex items-center gap-1.5 text-[11px] text-texto-3">
          <span>faixas</span>
          {caminho.map((f, i) => (
            <span key={i} className="flex items-center gap-1.5">
              {i > 0 && <span aria-hidden>→</span>}
              <span
                className="font-mono font-medium tabular"
                style={{ color: FAIXAS[f].corTexto }}
              >
                {f}
              </span>
            </span>
          ))}
          <span className="ml-auto font-mono tabular">
            {info.previa.length} s
          </span>
        </div>
      </div>

      <footer className="mt-3 flex shrink-0 items-center gap-2">
        <ul className="flex max-h-[44px] min-w-0 flex-1 flex-wrap gap-1 overflow-hidden">
          {info.testa.map((t) => (
            <li
              key={t}
              className="rounded-full bg-texto/[0.06] px-2 py-0.5 text-[11px] text-texto-2"
            >
              {t}
            </li>
          ))}
        </ul>
        {tocando ? (
          <button
            type="button"
            onClick={parar}
            className="h-9 shrink-0 rounded-full bg-elevado px-4 text-[13px] font-medium text-texto transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-texto"
          >
            Parar · {passo}/{info.previa.length}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => tocar(info.id)}
            disabled={!podeTocar}
            title={podeTocar ? undefined : motivo}
            className="h-9 shrink-0 rounded-full bg-texto px-4 text-[13px] font-medium text-white transition-colors hover:bg-texto/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-texto focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-texto/25"
          >
            {fim ? "Tocar de novo" : "Tocar"}
          </button>
        )}
      </footer>
    </article>
  );
}

export const CartaoCenario = memo(CartaoCenarioBase);

// ---------- o que o painel está recebendo agora ----------

function useSegundosDesde(desde: number | null) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  return desde === null
    ? null
    : Math.max(0, Math.floor((agora - desde) / 1000));
}

interface PropsAgora {
  leitura: Leitura | null;
  ultimaAtualizacao: number | null;
  estado: EstadoCenario;
  titulo: string | null;
  parar(): void;
}

function CardAgoraBase({
  leitura,
  ultimaAtualizacao,
  estado,
  titulo,
  parar,
}: PropsAgora) {
  const segundos = useSegundosDesde(ultimaAtualizacao);
  const semDados = segundos === null || segundos > 5;
  const f = leitura?.faixa ?? null;
  const info = f ? FAIXAS[f] : null;
  const [piscar, setPiscar] = useState(false);
  useEffect(() => {
    if (f !== 6) return;
    const id = setInterval(() => setPiscar((p) => !p), 300);
    return () => clearInterval(id);
  }, [f]);

  const situacao =
    estado.estado === "tocando"
      ? `tocando · ${estado.passo ?? 0} de ${estado.total ?? 0} s`
      : estado.estado === "fim"
        ? "fim do cenário · segurando o último estado"
        : estado.estado === "automatico"
          ? "rio automático do bridge simulado"
          : "sem cenário";

  return (
    <section
      className="card flex min-h-0 flex-col overflow-hidden p-5 2xl:p-6"
      aria-label="Agora no painel"
      aria-live="polite"
    >
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="text-[16px] font-medium text-texto 2xl:text-[18px]">
          Agora no painel
        </h2>
        <span className="text-[12px] text-texto-3 tabular">
          {segundos === null ? "sem leitura" : `há ${segundos} s`}
        </span>
      </header>
      <p className="mt-1 truncate text-[13px] text-texto-2">
        {titulo && (estado.estado === "tocando" || estado.estado === "fim") ? (
          <span className="font-medium text-texto">{titulo} · </span>
        ) : null}
        {situacao}
      </p>
      {estado.nota && estado.estado === "tocando" && (
        <p className="mt-1 text-[12px] font-medium text-texto">{estado.nota}</p>
      )}

      <div
        className={`mt-auto transition-opacity ${semDados ? "opacity-45" : ""}`}
      >
        <div className="flex items-baseline gap-1">
          <span className="text-[clamp(36px,6.5vh,80px)] font-medium leading-none tracking-tight text-texto tabular">
            {leitura?.indice ?? "–"}
          </span>
          <span className="text-[22px] text-texto-3">%</span>
          <span
            className="ml-3 text-[16px] font-medium"
            style={{ color: info?.corTexto }}
          >
            {info ? `faixa ${f} · ${info.nome}` : ""}
          </span>
        </div>
        <p className="mt-1 text-[13px] text-texto-2 tabular">
          {leitura
            ? `nível ${fmt1(leitura.nivelCm)} cm (${leitura.nivelPct}%) · ${nomeChuva(leitura.chuvaPct).toLowerCase()} ${leitura.chuvaPct}%`
            : "esperando uma linha DADOS"}
        </p>
        <div
          className="mt-3 flex items-end gap-2 [@media(max-height:820px)]:hidden"
          aria-label={f ? `LED ${f} aceso` : "LEDs apagados"}
        >
          {FAIXAS_LISTA.map((n) => (
            <Led
              key={n}
              cor={FAIXAS[n].cor}
              aceso={!semDados && f === n && (n !== 6 || !piscar)}
            />
          ))}
        </div>
        {semDados && segundos !== null && (
          <p className="mt-2 text-[12px] font-medium text-texto">
            o painel mostra “sem dados do Arduino”
          </p>
        )}
      </div>

      {(estado.estado === "tocando" || estado.estado === "fim") && (
        <button
          type="button"
          onClick={parar}
          className="mt-4 h-9 self-start rounded-full bg-elevado px-4 text-[13px] font-medium text-texto transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-texto"
        >
          Voltar ao rio automático
        </button>
      )}
    </section>
  );
}

export const CardAgora = memo(CardAgoraBase);
