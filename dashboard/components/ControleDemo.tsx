"use client";

import { useEffect, useState } from "react";
import { FAIXAS } from "@/lib/faixas";
import type { FonteSimulada, ModoDemo } from "@/lib/fontes/simulada";
import type { Faixa } from "@/lib/protocolo";

const FAIXAS_LISTA: Faixa[] = [1, 2, 3, 4, 5, 6];

function igual(a: ModoDemo, b: ModoDemo) {
  return a.tipo === b.tipo && (a.tipo !== "faixa" || (b.tipo === "faixa" && a.faixa === b.faixa));
}

/**
 * Controle pequeno para ensaiar a apresentação com a fonte simulada: força
 * cada faixa, "sem dados" e "desconectado". Atalhos: D abre/fecha,
 * 1-6 forçam a faixa, 0 volta ao automático, S = sem dados, X = desconectado.
 * Com a tecla H ele some de vez (H de novo traz de volta).
 */
export function ControleDemo({ fonte }: { fonte: FonteSimulada }) {
  const [aberto, setAberto] = useState(false);
  const [oculto, setOculto] = useState(false);
  const [modo, setModoUI] = useState<ModoDemo>(fonte.getModo());

  const setModo = (m: ModoDemo) => {
    fonte.setModo(m);
    setModoUI(m);
  };

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.tagName === "INPUT") return;
      const k = e.key.toLowerCase();
      if (k === "d") setAberto((v) => !v);
      else if (k === "h") setOculto((v) => !v);
      else if (k >= "1" && k <= "6") setModo({ tipo: "faixa", faixa: Number(k) as Faixa });
      else if (k === "0") setModo({ tipo: "auto" });
      else if (k === "s") setModo({ tipo: "sem-dados" });
      else if (k === "x") setModo({ tipo: "desconectado" });
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  if (oculto) return null;

  const botao = (m: ModoDemo, conteudo: React.ReactNode, titulo: string) => {
    const ativo = igual(modo, m);
    return (
      <button
        key={m.tipo === "faixa" ? `f${m.faixa}` : m.tipo}
        type="button"
        onClick={() => setModo(m)}
        aria-pressed={ativo}
        title={titulo}
        className={`flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-full border px-3 font-mono text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-crista ${
          ativo ? "border-crista/60 bg-crista/15 text-texto" : "border-vidro-borda bg-white/[0.03] text-texto-2 hover:text-texto"
        }`}
      >
        {conteudo}
      </button>
    );
  };

  return (
    <div className="fixed bottom-5 right-5 z-[45] flex flex-col items-end gap-2">
      {aberto && (
        <div
          className="w-[300px] rounded-3xl border border-vidro-borda p-4 shadow-[0_30px_60px_-20px_rgba(0,0,0,0.8)] backdrop-blur-xl"
          style={{ background: "rgb(11 22 40 / 0.92)" }}
        >
          <div className="mb-3 flex items-baseline justify-between">
            <p className="rotulo !text-[12px]">Demo · dados simulados</p>
            <button type="button" onClick={() => setOculto(true)} className="meta hover:text-texto-2" title="Esconder (H traz de volta)">
              esconder
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {botao({ tipo: "auto" }, "auto", "Simulação automática (0)")}
            {FAIXAS_LISTA.map((f) =>
              botao(
                { tipo: "faixa", faixa: f },
                <>
                  <span className="h-2 w-2 rounded-full" style={{ background: FAIXAS[f].cor }} aria-hidden />
                  {f}
                </>,
                `Forçar faixa ${f}: ${FAIXAS[f].nome} (${f})`,
              ),
            )}
          </div>
          <div className="mt-1.5 flex gap-1.5">
            {botao({ tipo: "sem-dados" }, "sem dados", "Parar as leituras; o aviso aparece depois de 5 s (S)")}
            {botao({ tipo: "desconectado" }, "desconectado", "Simular o cabo USB solto (X)")}
          </div>
          <p className="meta mt-3 !text-[12px] leading-relaxed">
            Teclas: 1–6 faixa · 0 auto · S sem dados · X desconectado · D abre/fecha · H esconde
          </p>
        </div>
      )}
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        className="rounded-full border border-vidro-borda bg-card/80 px-3.5 py-1.5 font-mono text-[12px] text-texto-3 opacity-60 backdrop-blur transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-crista"
      >
        demo{modo.tipo === "auto" ? "" : modo.tipo === "faixa" ? ` · faixa ${modo.faixa}` : ` · ${modo.tipo}`}
      </button>
    </div>
  );
}
