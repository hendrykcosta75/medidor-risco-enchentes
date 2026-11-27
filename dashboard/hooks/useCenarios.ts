"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { conectarBridge, type EstadoCenario } from "@/lib/bridge/cliente";
import type { Conexao } from "@/lib/fontes/tipos";
import { parseLinha, type Leitura } from "@/lib/protocolo";

export interface EstadoSimulacao {
  conexao: Conexao;
  origem: string;
  cenario: EstadoCenario;
  leitura: Leitura | null;
  ultimaAtualizacao: number | null;
  tocar(id: string): void;
  voltarAoAutomatico(): void;
}

const INICIAL: EstadoCenario = { id: null, estado: "indisponivel" };

/**
 * Aba Simulação: fala com o bridge para tocar os cenários e acompanha as
 * linhas DADOS que ele manda (as mesmas que o painel recebe).
 */
export function useCenarios(): EstadoSimulacao {
  const [conexao, setConexao] = useState<Conexao>("conectando");
  const [origem, setOrigem] = useState("");
  const [cenario, setCenario] = useState<EstadoCenario>(INICIAL);
  const [leitura, setLeitura] = useState<Leitura | null>(null);
  const [ultima, setUltima] = useState<number | null>(null);
  const bridge = useRef<ReturnType<typeof conectarBridge> | null>(null);

  useEffect(() => {
    const b = conectarBridge({
      aoReceberLinha(texto) {
        const l = parseLinha(texto);
        if (!l) return;
        setLeitura(l);
        setUltima(Date.now());
      },
      aoMudarConexao(c) {
        setConexao(c);
        if (c !== "conectado") setCenario((atual) => (atual.estado === "indisponivel" ? atual : INICIAL));
      },
      aoMudarOrigem: setOrigem,
      aoMudarCenario: setCenario,
    });
    bridge.current = b;
    return () => {
      bridge.current = null;
      b.parar();
    };
  }, []);

  const tocar = useCallback((id: string) => void bridge.current?.cenario(id), []);
  const voltarAoAutomatico = useCallback(() => void bridge.current?.cenario(null), []);

  return { conexao, origem, cenario, leitura, ultimaAtualizacao: ultima, tocar, voltarAoAutomatico };
}
