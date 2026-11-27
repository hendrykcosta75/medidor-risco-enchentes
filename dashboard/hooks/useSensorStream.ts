"use client";

import { useEffect, useState } from "react";
import type { Leitura } from "@/lib/protocolo";
import type { Conexao, FonteSensor } from "@/lib/fontes/tipos";

export type StatusSensor = "conectando" | "ao vivo" | "sem dados" | "desconectado";

export interface EstadoSensor {
  leitura: Leitura | null;
  status: StatusSensor;
  ultimaAtualizacao: number | null;
  /** de onde vêm os dados, para o topo */
  origem: string;
  /** chegam linhas da serial, mas nenhuma é DADOS: outro sketch gravado */
  outroSketch: boolean;
}

// linhas do próprio medidor_enchentes que não são leitura
const BOOT_MEDIDOR = /^(Medidor de enchentes pronto|DADOS;nivel_cm)/;

/** Sem leitura por mais que isso, o painel mostra "sem dados do Arduino". */
export const LIMITE_SEM_DADOS_MS = 5000;

/**
 * Liga o painel a uma FonteSensor: a do WebSocket do bridge (que cuida da
 * reconexão) ou a simulada. Enquanto a página não decidiu qual, fonte é null.
 */
export function useSensorStream(fonte: FonteSensor | null): EstadoSensor {
  const [leitura, setLeitura] = useState<Leitura | null>(null);
  const [ultimaAtualizacao, setUltima] = useState<number | null>(null);
  const [conexao, setConexao] = useState<Conexao>("conectando");
  const [velha, setVelha] = useState(false);
  const [origem, setOrigem] = useState("");
  const [estranhas, setEstranhas] = useState(0);

  useEffect(() => {
    if (!fonte) return;
    return fonte.iniciar({
      aoReceber(l) {
        setLeitura(l);
        setUltima(Date.now());
        setVelha(false);
        setEstranhas(0);
      },
      aoMudarConexao: setConexao,
      aoMudarOrigem: setOrigem,
      aoLinhaIgnorada(linha) {
        if (linha.trim() && !BOOT_MEDIDOR.test(linha)) setEstranhas((n) => n + 1);
      },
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

  return { leitura, status, ultimaAtualizacao, origem, outroSketch: estranhas >= 3 && status !== "ao vivo" };
}
