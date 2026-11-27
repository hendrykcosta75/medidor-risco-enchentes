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

  const botao = (m: ModoDemo, conteudo: React.ReactNode, titulo: string, extra = "") => {
    const ativo = igual(modo, m);
    return (
      <button
        key={m.tipo === "faixa" ? `f${m.faixa}` : m.tipo}
        type="button"
        onClick={() => setModo(m)}
        aria-pressed={ativo}
        title={titulo}
        className={`flex h-8 items-center justify-center gap-1.5 rounded-md text-[13px] tabular transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-texto-3 ${extra} ${
          ativo ? "bg-white/[0.08] font-medium text-texto" : "text-texto-2 hover:bg-white/[0.04] hover:text-texto"
        }`}
      >
        {conteudo}
      </button>
    );
  };

  return (
    <div className="fixed bottom-6 right-6 z-[45] flex flex-col items-end gap-2">
      {aberto && (
        <div className="w-[296px] rounded-xl border border-borda-forte bg-elevado p-3 shadow-[0_16px_32px_-16px_rgba(0,0,0,0.8)]">
          <div className="mb-2 flex h-6 items-center justify-between px-1">
            <p className="text-[13px] text-texto-2">Dados simulados</p>
            <button type="button" onClick={() => setOculto(true)} className="text-[12px] text-texto-3 hover:text-texto-2" title="H traz de volta">
              Esconder
            </button>
          </div>
          <p className="mb-1 px-1 text-[12px] text-texto-3">Faixa</p>
          <div className="grid grid-cols-7 gap-1">
            {botao({ tipo: "auto" }, "Auto", "Simulação automática (tecla 0)")}
            {FAIXAS_LISTA.map((f) =>
              botao(
                { tipo: "faixa", faixa: f },
                <>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: FAIXAS[f].cor }} aria-hidden />
                  {f}
                </>,
                `${FAIXAS[f].nome} (tecla ${f})`,
              ),
            )}
          </div>
          <p className="mb-1 mt-3 px-1 text-[12px] text-texto-3">Conexão</p>
          <div className="grid grid-cols-2 gap-1">
            {botao({ tipo: "sem-dados" }, "Sem dados", "Para as leituras; o aviso aparece depois de 5 s (tecla S)")}
            {botao({ tipo: "desconectado" }, "Desconectado", "Simula o cabo USB solto (tecla X)")}
          </div>
          <p className="mt-3 border-t border-borda px-1 pt-2 font-mono text-[11px] leading-relaxed text-texto-3">
            0–6 faixa · S · X · D abre · H esconde
          </p>
        </div>
      )}
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        className="h-8 rounded-md border border-borda bg-superficie px-3 text-[12px] text-texto-3 transition-colors duration-150 hover:text-texto-2 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-texto-3"
      >
        Demo{modo.tipo === "auto" ? "" : modo.tipo === "faixa" ? ` · faixa ${modo.faixa}` : modo.tipo === "sem-dados" ? " · sem dados" : " · desconectado"}
      </button>
    </div>
  );
}
