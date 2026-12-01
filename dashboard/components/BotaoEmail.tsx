"use client";

import { useEffect, useRef, useState } from "react";
import { useAlertas } from "@/hooks/useAlertas";

// Botão de email no topo: mostra quantos destinatários recebem os alertas e
// abre um painel para adicionar e remover endereços, ligar o disparo com
// dados simulados e mandar um email de teste. A lista mora no bridge
// (data/emails.json); o envio também é feito lá, nunca no navegador.

const hora = (t: number) => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

export function BotaoEmail() {
  const { estado, erro, comando } = useAlertas();
  const [aberto, setAberto] = useState(false);
  const [novo, setNovo] = useState("");
  const caixa = useRef<HTMLDivElement>(null);

  // fecha ao clicar fora ou apertar Esc
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (!caixa.current?.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  const n = estado?.destinatarios.length ?? 0;
  const falhou = estado?.ultimoEnvio && !estado.ultimoEnvio.ok;
  const adicionar = () => {
    if (!novo.trim()) return;
    comando({ acao: "adicionar", email: novo.trim() });
    setNovo("");
  };

  return (
    <div ref={caixa} className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        aria-label={estado ? `Alertas por email: ${n} destinatário${n === 1 ? "" : "s"}` : "Alertas por email (bridge desligado)"}
        title="Alertas por email"
        className="relative flex h-8 items-center gap-1.5 rounded-full bg-white/20 pl-2.5 pr-3 text-[13px] text-white transition-colors duration-150 hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white 2xl:h-10 2xl:text-[15px]"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="3" y="5" width="18" height="14" rx="2.5" />
          <path d="m4 7 8 6 8-6" />
        </svg>
        <span className="tabular">{estado ? n : "–"}</span>
        {falhou && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#EF4444] ring-2 ring-white/80" aria-hidden />}
      </button>

      {aberto && (
        <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-[380px] rounded-[22px] bg-white p-5 text-texto shadow-[0_24px_60px_-24px_rgb(16_42_84/0.55)]">
          <p className="text-[16px] font-medium">Alertas por email</p>
          <p className="mt-1 text-[13px] leading-relaxed text-texto-2">
            Um email ao entrar na faixa 5 (perigo) e na 6 (transbordo), no máximo um por faixa a cada 10 min, e outro quando voltar ao normal.
          </p>

          {!estado ? (
            <p className="mt-4 rounded-2xl bg-texto/[0.04] px-3 py-2.5 text-[13px] text-texto-2">O bridge está desligado. Rodem npm run dev:all.</p>
          ) : (
            <>
              <ul className="mt-4 max-h-[180px] space-y-1 overflow-y-auto">
                {estado.destinatarios.length === 0 && <li className="text-[13px] text-texto-3">Nenhum email ainda.</li>}
                {estado.destinatarios.map((e) => (
                  <li key={e} className="group flex items-center gap-2 rounded-xl px-2 py-1.5 text-[14px] hover:bg-texto/[0.04]">
                    <span className="min-w-0 flex-1 truncate">{e}</span>
                    <button
                      type="button"
                      onClick={() => comando({ acao: "remover", email: e })}
                      aria-label={`Remover ${e}`}
                      className="rounded-full px-2 text-[16px] leading-none text-texto-3 hover:bg-texto/[0.07] hover:text-texto"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>

              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  adicionar();
                }}
              >
                <input
                  type="email"
                  value={novo}
                  onChange={(e) => setNovo(e.target.value)}
                  placeholder="nome@exemplo.com"
                  aria-label="Novo email"
                  className="h-10 min-w-0 flex-1 rounded-full border border-borda bg-texto/[0.03] px-4 text-[14px] placeholder:text-texto-3 focus:border-borda-forte focus:outline-none"
                />
                <button type="submit" className="h-10 rounded-full bg-texto px-4 text-[13px] font-medium text-white hover:bg-texto/85">
                  Adicionar
                </button>
              </form>
              {erro && <p className="mt-2 text-[12.5px] text-[#B91C1C]">{erro}</p>}

              <label className="mt-4 flex cursor-pointer items-center gap-3 border-t border-borda pt-4 text-[13.5px]">
                <span className="flex-1">
                  Disparar com dados simulados
                  <span className="block text-[12px] text-texto-3">
                    {estado.simulado ? "O bridge está simulado agora: sem isto, nenhum alerta sai." : "O Arduino é real agora: os alertas saem sempre, menos durante um cenário da aba Simulação."}
                  </span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={estado.dispararSimulados}
                  onClick={() => comando({ acao: "simulados", valor: !estado.dispararSimulados })}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${estado.dispararSimulados ? "bg-texto" : "bg-texto/20"}`}
                >
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-[left] ${estado.dispararSimulados ? "left-[22px]" : "left-0.5"}`} />
                </button>
              </label>

              <div className="mt-4 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => comando({ acao: "teste" })}
                  disabled={estado.enviando || n === 0}
                  className="h-9 rounded-full border border-borda-forte px-4 text-[13px] font-medium hover:bg-texto/[0.04] disabled:opacity-50"
                >
                  {estado.enviando ? "Enviando…" : "Enviar email de teste"}
                </button>
                {estado.ultimoEnvio && (
                  <p className={`min-w-0 flex-1 text-[12px] leading-snug ${estado.ultimoEnvio.ok ? "text-texto-3" : "text-[#B91C1C]"}`}>
                    {estado.ultimoEnvio.ok
                      ? `${hora(estado.ultimoEnvio.quando)} · enviado a ${estado.ultimoEnvio.para}: ${estado.ultimoEnvio.assunto?.replace("[Medidor de Enchente] ", "")}`
                      : `${hora(estado.ultimoEnvio.quando)} · ${estado.ultimoEnvio.erro}`}
                  </p>
                )}
              </div>
              <p className="mt-3 text-[11.5px] text-texto-3">
                De {estado.remetente} · {estado.transporte}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
