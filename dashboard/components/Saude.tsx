"use client";

import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { CONFIG, FAIXAS, chuvaPctDoAdc, fmt1, nomeChuva } from "@/lib/faixas";
import { COMANDOS, PINOS_LED } from "@/lib/hardware/protocolo";
import type { EstadoHardware, LinhaLog } from "@/hooks/useHardware";
import type { Faixa } from "@/lib/protocolo";

type Enviar = (comando: string) => void;

// ---------- peças comuns ----------

function Botao({ children, onClick, ativo = false, titulo, submit = false }: { children: ReactNode; onClick?: () => void; ativo?: boolean; titulo?: string; submit?: boolean }) {
  return (
    <button
      type={submit ? "submit" : "button"}
      onClick={onClick}
      title={titulo}
      aria-pressed={ativo || undefined}
      className={`h-9 whitespace-nowrap rounded-full px-4 text-[14px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agua 2xl:h-10 2xl:px-5 2xl:text-[15px] ${
        ativo ? "bg-texto text-white" : "bg-elevado text-texto hover:bg-white/85"
      }`}
    >
      {children}
    </button>
  );
}

/** Interruptor liga/desliga (role="switch"). */
function Interruptor({ ligado, aoMudar, rotulo }: { ligado: boolean; aoMudar(): void; rotulo: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligado}
      aria-label={rotulo}
      title={rotulo}
      onClick={aoMudar}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agua ${ligado ? "bg-texto" : "bg-texto/15"}`}
    >
      <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow-[0_1px_3px_rgb(16_42_84/0.35)] transition-[left] duration-150 ${ligado ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

function Cabecalho({ titulo, detalhe, children }: { titulo: string; detalhe: string; children?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <div className="flex items-baseline gap-3">
        <h2 className="text-[15px] font-medium text-texto 2xl:text-[17px]">{titulo}</h2>
        <span className="meta font-mono">{detalhe}</span>
      </div>
      {children}
    </div>
  );
}

// ---------- LEDs ----------

/** LED de 5 mm de perfil: cúpula, aba na base e as duas pernas (a do ânodo,
 *  mais comprida). Apagado fica na cor dele bem clara; aceso brilha. */
export function Led({ cor, aceso }: { cor: string; aceso: boolean }) {
  return (
    <svg viewBox="0 0 24 44" className="h-14 w-[30px] overflow-visible" role="img" aria-label={aceso ? "aceso" : "apagado"}>
      {aceso && <circle cx="12" cy="11" r="13" fill={cor} opacity="0.28" style={{ filter: "blur(4px)" }} />}
      {/* pernas */}
      <path d="M9 24v14M15 24v18" stroke="#9AA6B8" strokeWidth="1.6" strokeLinecap="round" />
      {/* corpo: cúpula e aba */}
      <path
        d="M4 22V11a8 8 0 0 1 16 0v11z"
        fill={cor}
        fillOpacity={aceso ? 1 : 0.35}
        stroke={cor}
        strokeOpacity={aceso ? 1 : 0.7}
        strokeWidth="1"
        style={{ transition: "fill-opacity 150ms, stroke-opacity 150ms" }}
      />
      <rect x="2.5" y="21.5" width="19" height="3" rx="1" fill={cor} fillOpacity={aceso ? 1 : 0.5} />
      {/* reflexo da cúpula */}
      <path d="M7.5 17V11.5a4.5 4.5 0 0 1 3-4.2" fill="none" stroke="#fff" strokeOpacity={aceso ? 0.75 : 0.6} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

const NOMES_LED = ["verde", "verde", "amarelo", "laranja", "vermelho", "vermelho (pisca)"];

function CardLedsBase({ leds, sequencia, diag, enviar }: { leds: boolean[]; sequencia: boolean; diag: EstadoHardware["diagLeds"]; enviar: Enviar }) {
  const todosAcesos = leds.every(Boolean);
  const temDiag = diag.some((d) => d !== null);
  return (
    <section className="card flex h-full flex-col p-6 2xl:p-8" aria-label="LEDs">
      <Cabecalho titulo="LEDs" detalhe="D7 a D2 · 330 Ω">
        <span className="meta">{sequencia ? "sequência em andamento" : `${leds.filter(Boolean).length} de 6 acesos`}</span>
      </Cabecalho>

      <div className="mt-6 grid grid-cols-[40px_1fr_48px_120px_96px] items-center gap-x-4 border-b border-borda pb-2 text-[12px] text-texto-3 2xl:text-[13px]">
        <span />
        <span>LED</span>
        <span>Pino</span>
        <span>Diagnóstico</span>
        <span />
      </div>
      <ul className="flex flex-1 flex-col">
        {PINOS_LED.map((pino, i) => {
          const cor = FAIXAS[(i + 1) as Faixa].cor;
          const aceso = leds[i];
          return (
            <li key={pino} className="grid min-h-14 flex-1 grid-cols-[40px_1fr_48px_120px_96px] items-center gap-x-4 border-b border-borda">
              <Led cor={cor} aceso={aceso} />
              <span className="text-[15px] text-texto 2xl:text-[17px]">
                LED {i + 1} <span className="text-texto-3">· {NOMES_LED[i]}</span>
              </span>
              <span className="font-mono text-[14px] tabular text-texto-2">D{pino}</span>
              <span className={`text-[14px] ${diag[i] === "falha" ? "text-[#DC2626]" : diag[i] === "ok" ? "text-texto-2" : "text-texto-3"}`}>
                {diag[i] === "ok" ? "Conduz" : diag[i] === "falha" ? "Sem caminho" : "—"}
              </span>
              <span className="flex justify-end">
                <Interruptor
                  ligado={aceso && !sequencia}
                  rotulo={`LED ${i + 1} (comando ${i + 1})`}
                  // ligar = comando 1–6 (o sketch acende só esse LED); desligar: o sketch não tem
                  // "apaga um", então "a" quando todos estão acesos, ou "aa" (acende e apaga todos)
                  aoMudar={() => enviar(aceso ? (todosAcesos ? COMANDOS.alternarTodos : COMANDOS.alternarTodos.repeat(2)) : COMANDOS.segurarLed(i))}
                />
              </span>
            </li>
          );
        })}
      </ul>

      <div className="mt-6 flex flex-wrap gap-2">
        <Botao onClick={() => enviar(COMANDOS.sequencia)} ativo={sequencia} titulo="Comando l: acende um por um, D7 a D2">
          Sequência
        </Botao>
        <Botao onClick={() => enviar(COMANDOS.alternarTodos)} ativo={todosAcesos && !sequencia} titulo="Comando a: acende ou apaga todos">
          {todosAcesos && !sequencia ? "Apagar todos" : "Acender todos"}
        </Botao>
        <Botao onClick={() => enviar(COMANDOS.diagnosticoLeds)} titulo="Comando d: testa o caminho de cada LED até o GND">
          Diagnóstico elétrico
        </Botao>
      </div>
      <p className="meta mt-3">
        {temDiag && diag.some((d) => d === "falha")
          ? "“Sem caminho”: LED invertido, resistor solto ou sem GND."
          : "O diagnóstico usa o pull-up interno: “Conduz” quer dizer LED e resistor ligados até o GND."}
      </p>
    </section>
  );
}
export const CardLeds = memo(CardLedsBase);

// ---------- HC-SR04 ----------

const Y_MAX = 40; // cm

function GraficoDistancia({ historico }: { historico: (number | null)[] }) {
  const w = 600;
  const h = 200;
  const n = 60;
  const pontos = historico.map((d, i) => {
    const x = ((n - historico.length + i) / (n - 1)) * w;
    return d === null ? null : `${x.toFixed(1)},${(h - (Math.min(d, Y_MAX) / Y_MAX) * h).toFixed(1)}`;
  });
  // quebra a linha onde não houve eco
  const trechos: string[] = [];
  let atual: string[] = [];
  for (const p of pontos) {
    if (p) atual.push(p);
    else if (atual.length) {
      trechos.push(atual.join(" "));
      atual = [];
    }
  }
  if (atual.length) trechos.push(atual.join(" "));

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[40px_1fr] gap-3">
      <div className="flex flex-col justify-between py-0 text-right font-mono text-[12px] tabular text-texto-3">
        {[40, 30, 20, 10, 0].map((v) => (
          <span key={v} className="leading-none">
            {v}
          </span>
        ))}
      </div>
      <div className="flex min-h-0 flex-col">
        <div className="relative min-h-0 flex-1 border-b border-borda-forte">
          <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            {[0.25, 0.5, 0.75].map((f) => (
              <line key={f} x1="0" x2={w} y1={h * f} y2={h * f} stroke="rgb(15 37 64 / 0.07)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            ))}
            <line x1="0" x2={w} y1="0" y2="0" stroke="rgb(15 37 64 / 0.07)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            {trechos.map((t, i) => (
              <polyline key={i} points={t} fill="none" stroke="#0284C7" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
        </div>
        <div className="mt-2 flex justify-between font-mono text-[12px] tabular text-texto-3">
          <span>−60 s</span>
          <span>−30 s</span>
          <span>agora</span>
        </div>
      </div>
    </div>
  );
}

function CardUltrassomBase({ estado, enviar }: { estado: EstadoHardware; enviar: Enviar }) {
  const { distanciaCm, semEco, historicoDist, diagUltrassom: dg } = estado;
  return (
    <section className="card flex h-full flex-col p-6 2xl:p-8" aria-label="Sensor ultrassônico">
      <Cabecalho titulo="Ultrassônico HC-SR04" detalhe="TRIG D9 · ECHO D10" />
      <p className="valor mt-4">
        {semEco ? (
          <span className="text-[#DC2626]">Sem eco</span>
        ) : distanciaCm === null ? (
          <span className="text-texto-3">—</span>
        ) : (
          <>
            {fmt1(distanciaCm)}
            <span className="ml-2 text-[0.42em] font-normal tracking-normal text-texto-3">cm</span>
          </>
        )}
      </p>
      <p className="meta mt-2">Distância até o obstáculo · mede de ~2 a 400 cm</p>

      <div className="mt-6 flex min-h-0 flex-1 flex-col">
        <GraficoDistancia historico={historicoDist} />
      </div>

      <div className="mt-6 flex items-center justify-between gap-4 border-t border-borda pt-4">
        <div className="min-w-0 text-[14px]">
          {dg.d9 === null ? (
            <span className="text-texto-3">Confere se TRIG e ECHO estão nos pinos certos.</span>
          ) : (
            <>
              <span className="font-mono tabular text-texto-3">
                D9 {dg.d9 ?? "—"} · D10 {dg.d10 ?? "—"}
              </span>
              <span className={`ml-3 ${dg.ok === false ? "text-[#DC2626]" : "text-texto-2"}`}>
                {dg.ok ? "Ligação correta" : dg.conclusao ?? "…"}
              </span>
            </>
          )}
        </div>
        <Botao onClick={() => enviar(COMANDOS.diagnosticoUltrassom)} titulo="Comando u">
          Diagnosticar fiação
        </Botao>
      </div>
    </section>
  );
}
export const CardUltrassom = memo(CardUltrassomBase);

// ---------- buzzer ----------

function CardBuzzerBase({ tocando, enviar }: { tocando: boolean; enviar: Enviar }) {
  return (
    <section className="card flex items-center justify-between gap-4 p-6 2xl:p-8" aria-label="Buzzer">
      <div>
        <Cabecalho titulo="Buzzer" detalhe="D8 · 2 kHz" />
        <p className="meta mt-2">{tocando ? "Tocando…" : "Três bipes de 200 ms"}</p>
      </div>
      <Botao onClick={() => enviar(COMANDOS.buzzer)} ativo={tocando} titulo="Comando b">
        Bipar
      </Botao>
    </section>
  );
}
export const CardBuzzer = memo(CardBuzzerBase);

// ---------- sensor de chuva ----------

function CardChuvaBrutaBase({ adc }: { adc: number | null }) {
  const pct = adc === null ? null : chuvaPctDoAdc(adc);
  const posicao = (v: number) => `${(v / 1023) * 100}%`;
  const suspeito = adc !== null && adc < 30;
  return (
    <section className="card p-6 2xl:p-8" aria-label="Sensor de chuva">
      <Cabecalho titulo="Sensor de chuva YL-83" detalhe="A0" />
      <div className="mt-4 flex items-baseline gap-3">
        <p className="valor">{adc === null ? <span className="text-texto-3">—</span> : adc}</p>
        <span className="meta">leitura bruta do ADC, 0 a 1023</span>
      </div>

      {/* escala do ADC com os pontos de calibração */}
      <div className="relative mt-6 h-10">
        <div className="absolute inset-x-0 top-3 h-1.5 rounded-[2px] bg-texto/[0.07]" />
        <div
          className="absolute top-3 h-1.5 rounded-[2px] bg-texto-3/40"
          style={{ left: posicao(CONFIG.chuvaAdcMolhado), right: 0 }}
          aria-hidden
        />
        {adc !== null && (
          <div className="absolute top-0 h-7 w-0.5 bg-texto transition-[left] duration-150" style={{ left: posicao(adc) }} aria-hidden />
        )}
        <span className="absolute top-6 -translate-x-1/2 font-mono text-[12px] tabular text-texto-3" style={{ left: posicao(CONFIG.chuvaAdcMolhado) }}>
          {CONFIG.chuvaAdcMolhado} molhado
        </span>
        <span className="absolute right-0 top-6 font-mono text-[12px] tabular text-texto-3">{CONFIG.chuvaAdcSeco} seco</span>
      </div>

      <p className="mt-4 text-[14px] text-texto-2 2xl:text-[15px]">
        {suspeito ? (
          <span className="text-[#DC2626]">Leitura perto de 0: cabo do AO solto ou sensor sem 5 V.</span>
        ) : pct === null ? (
          "Aguardando leitura"
        ) : (
          <>
            Vira <span className="tabular text-texto">{pct}%</span> de chuva no medidor · {nomeChuva(pct).toLowerCase()}
          </>
        )}
      </p>
    </section>
  );
}
export const CardChuvaBruta = memo(CardChuvaBrutaBase);

// ---------- monitor serial ----------

const hora = (t: number) => new Date(t).toLocaleTimeString("pt-BR", { hour12: false });

function MonitorSerialBase({ log, enviar }: { log: LinhaLog[]; enviar: Enviar }) {
  const listaRef = useRef<HTMLDivElement>(null);
  const [texto, setTexto] = useState("");
  const [seguir, setSeguir] = useState(true);

  useEffect(() => {
    const el = listaRef.current;
    if (el && seguir) el.scrollTop = el.scrollHeight;
  }, [log, seguir]);

  return (
    <section className="card flex h-full min-h-0 flex-col p-6 2xl:p-8" aria-label="Monitor serial">
      <Cabecalho titulo="Monitor serial" detalhe="9600 baud">
        <div className="flex gap-2">
          <Botao onClick={() => enviar(COMANDOS.leitura)} titulo="Comando r">
            Ler agora
          </Botao>
          <Botao onClick={() => enviar(COMANDOS.ajuda)} titulo="Comando h">
            Ajuda
          </Botao>
        </div>
      </Cabecalho>

      <div
        ref={listaRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          setSeguir(el.scrollHeight - el.scrollTop - el.clientHeight < 24);
        }}
        className="mt-4 min-h-0 flex-1 overflow-y-auto rounded-2xl bg-elevado px-4 py-3 font-mono text-[12px] leading-[20px] 2xl:text-[13px] 2xl:leading-[22px]"
        role="log"
        aria-live="off"
      >
        {log.map((l) => (
          <div key={l.id} className="flex gap-3 whitespace-pre-wrap break-all">
            <span className="shrink-0 tabular text-texto-3/70">{hora(l.hora)}</span>
            <span className={l.enviada ? "text-crista" : "text-texto-2"}>
              {l.enviada ? `→ ${l.texto}` : l.texto || " "}
            </span>
          </div>
        ))}
      </div>

      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!texto.trim()) return;
          enviar(texto.trim());
          setTexto("");
        }}
      >
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Comando (1–6, l, a, d, u, b, r, h)"
          maxLength={8}
          className="h-9 min-w-0 flex-1 rounded-full bg-elevado px-4 font-mono text-[13px] text-texto placeholder:text-texto-3 focus:outline-none focus:ring-2 focus:ring-agua 2xl:h-10"
          aria-label="Comando para o Arduino"
        />
        <Botao submit titulo="Enter também envia">
          Enviar
        </Botao>
      </form>
    </section>
  );
}
export const MonitorSerial = memo(MonitorSerialBase);
