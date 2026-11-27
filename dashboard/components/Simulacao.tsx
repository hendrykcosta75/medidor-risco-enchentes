"use client";

import { memo, useEffect, useState } from "react";
import { FAIXAS, fmt1, nomeChuva } from "@/lib/faixas";
import type { EstadoCenario } from "@/lib/bridge/cliente";
import type { Faixa, Leitura } from "@/lib/protocolo";
import { IconePeca } from "./IconesCircuito";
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

const FAIXAS_LISTA: Faixa[] = [1, 2, 3, 4, 5, 6];

// ---------- ícone de um cenário ----------

const Icone3D = ({ nome, alt, grande = false }: { nome: string; alt: string; grande?: boolean }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img
    src={`/icones/${nome}.png`}
    alt={alt}
    className={`${grande ? "h-[min(96px,100%)]" : "h-[min(72px,100%)]"} w-auto object-contain drop-shadow-[0_10px_14px_rgb(16_42_84/0.18)]`}
  />
);
const Seta = () => (
  <span className="text-[20px] text-texto-3" aria-hidden>
    →
  </span>
);

/** O que acontece no cenário, em ícones (os mesmos 3D do painel). */
function IconeCenario({ id }: { id: string }) {
  switch (id) {
    case "seco":
      return <Icone3D nome="sun" alt="sol, sem chuva" grande />;
    case "chuva-fraca":
      return (
        <>
          <Icone3D nome="sun" alt="sol" />
          <Seta />
          <Icone3D nome="sun_behind_rain_cloud" alt="chuva fraca" />
        </>
      );
    case "chuva-forte":
      return <Icone3D nome="cloud_with_rain" alt="chuva forte" grande />;
    case "enchente":
      return (
        <>
          <Icone3D nome="cloud_with_lightning_and_rain" alt="tempestade" />
          <Icone3D nome="house" alt="casa na beira do rio" />
        </>
      );
    case "escoamento":
      return (
        <>
          <Icone3D nome="cloud_with_rain" alt="chuva" />
          <Seta />
          <Icone3D nome="sun" alt="sol" />
        </>
      );
    case "fronteira":
      return (
        <div className="flex items-end gap-3" aria-label="LEDs das faixas 2 e 3">
          <div className="origin-bottom scale-125">
            <Led cor={FAIXAS[2].cor} aceso />
          </div>
          <span className="pb-3 text-[20px] text-texto-3" aria-hidden>
            ⇄
          </span>
          <div className="origin-bottom scale-125">
            <Led cor={FAIXAS[3].cor} aceso />
          </div>
        </div>
      );
    case "sem-eco":
      return (
        <div className="relative" aria-label="HC-SR04 sem eco">
          <div className="origin-center scale-[2.2]">
            <IconePeca id="hcsr04" cor="#2f6fd6" />
          </div>
          <span className="absolute -right-6 -top-5 flex h-6 w-6 items-center justify-center rounded-full bg-[#DC2626] text-[13px] font-bold text-white ring-2 ring-white">
            ✕
          </span>
        </div>
      );
    default:
      return null;
  }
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

      {/* os ícones ficam com a altura que sobrar: em tela baixa eles encolhem e o botão continua dentro do cartão */}
      <div className="mt-3 flex min-h-[48px] flex-1 items-center justify-center gap-3">
        <IconeCenario id={info.id} />
      </div>
      {meu && (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-texto/[0.08]" aria-label={`passo ${passo} de ${info.previa.length}`}>
          <div className="h-full rounded-full bg-texto transition-[width] duration-1000 ease-linear" style={{ width: `${((passo ?? 0) / info.previa.length) * 100}%` }} />
        </div>
      )}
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
