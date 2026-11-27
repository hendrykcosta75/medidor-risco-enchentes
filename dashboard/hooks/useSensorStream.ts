"use client";

import { useEffect, useState } from "react";
import type { Leitura } from "@/lib/protocolo";
import type { Conexao, FonteSensor } from "@/lib/fontes/tipos";

export type StatusSensor = "conectando" | "ao vivo" | "sem dados" | "desconectado";

export interface EstadoSensor {
  leitura: Leitura | null;
  status: StatusSensor;
  ultimaAtualizacao: number | null;
}

/** Sem leitura por mais que isso, o painel mostra "sem dados do Arduino". */
export const LIMITE_SEM_DADOS_MS = 5000;

/**
 * Liga o painel a uma FonteSensor. A fonte é trocável: hoje a simulada,
 * na fase 2 a do WebSocket do bridge (que cuida da reconexão com backoff).
 */
export function useSensorStream(fonte: FonteSensor): EstadoSensor {
  const [leitura, setLeitura] = useState<Leitura | null>(null);
  const [ultimaAtualizacao, setUltima] = useState<number | null>(null);
  const [conexao, setConexao] = useState<Conexao>("conectando");
  const [velha, setVelha] = useState(false);

  useEffect(() => {
    return fonte.iniciar({
      aoReceber(l) {
        setLeitura(l);
        setUltima(Date.now());
        setVelha(false);
      },
      aoMudarConexao: setConexao,
    });
  }, [fonte]);

  // marca "sem dados" quando a última leitura passa do limite
  useEffect(() => {
    if (ultimaAtualizacao === null) return;
    const falta = ultimaAtualizacao + LIMITE_SEM_DADOS_MS - Date.now();
    const id = setTimeout(() => setVelha(true), Math.max(0, falta));
    return () => clearTimeout(id);
  }, [ultimaAtualizacao]);

  let status: StatusSensor;
  if (conexao === "desconectado") status = "desconectado";
  else if (conexao === "conectando" || ultimaAtualizacao === null) status = "conectando";
  else status = velha ? "sem dados" : "ao vivo";

  return { leitura, status, ultimaAtualizacao };
}
