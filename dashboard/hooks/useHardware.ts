"use client";

import { useCallback, useEffect, useReducer, useState } from "react";
import { parseLinhaHardware, type EventoHardware } from "@/lib/hardware/protocolo";
import type { FonteHardware } from "@/lib/hardware/tipos";
import type { Conexao } from "@/lib/fontes/tipos";

export type ResultadoDiag = "ok" | "falha" | null;

export interface LinhaLog {
  id: number;
  hora: number;
  texto: string;
  enviada?: boolean;
}

export interface EstadoHardware {
  conexao: Conexao;
  ultimaLeitura: number | null;
  distanciaCm: number | null;
  semEco: boolean;
  chuvaAdc: number | null;
  historicoDist: (number | null)[]; // últimos 60 s
  leds: boolean[];
  sequencia: boolean;
  buzzer: boolean;
  diagLeds: ResultadoDiag[];
  diagUltrassom: { d9: number | null; d10: number | null; conclusao: string | null; ok: boolean | null };
  log: LinhaLog[];
}

const INICIAL: EstadoHardware = {
  conexao: "conectando",
  ultimaLeitura: null,
  distanciaCm: null,
  semEco: false,
  chuvaAdc: null,
  historicoDist: [],
  leds: Array(6).fill(false),
  sequencia: false,
  buzzer: false,
  diagLeds: Array(6).fill(null),
  diagUltrassom: { d9: null, d10: null, conclusao: null, ok: null },
  log: [],
};

type Acao =
  | { tipo: "linha"; texto: string; hora: number; enviada?: boolean }
  | { tipo: "conexao"; conexao: Conexao };

let proximoId = 1;
const MAX_LOG = 200;
const MAX_HIST = 60;

function aplicar(s: EstadoHardware, e: EventoHardware, hora: number): EstadoHardware {
  switch (e.tipo) {
    case "leitura":
      return {
        ...s,
        ultimaLeitura: hora,
        distanciaCm: e.distanciaCm,
        semEco: e.distanciaCm === null,
        chuvaAdc: e.chuvaAdc,
        historicoDist: [...s.historicoDist, e.distanciaCm].slice(-MAX_HIST),
      };
    case "led":
      return { ...s, leds: s.leds.map((_, i) => i === e.indice) };
    case "todos":
      return { ...s, leds: s.leds.map(() => e.acesos) };
    case "sequencia":
      return { ...s, sequencia: e.ativa, leds: e.ativa ? s.leds : s.leds.map(() => false) };
    case "diag-led": {
      const diagLeds = [...s.diagLeds];
      diagLeds[e.indice] = e.ok ? "ok" : "falha";
      // o diagnóstico apaga os LEDs no sketch
      return { ...s, diagLeds, leds: s.leds.map(() => false) };
    }
    case "diag-ultrassom-pino":
      return {
        ...s,
        diagUltrassom: { ...s.diagUltrassom, [e.pino === 9 ? "d9" : "d10"]: e.valor, conclusao: null, ok: null },
      };
    case "diag-ultrassom-conclusao":
      return { ...s, diagUltrassom: { ...s.diagUltrassom, conclusao: e.texto, ok: e.ok } };
    case "buzzer":
      return { ...s, buzzer: e.tocando };
  }
}

function reduzir(s: EstadoHardware, a: Acao): EstadoHardware {
  if (a.tipo === "conexao") return { ...s, conexao: a.conexao };
  const log = [...s.log, { id: proximoId++, hora: a.hora, texto: a.texto, enviada: a.enviada }].slice(-MAX_LOG);
  if (a.enviada) return { ...s, log };
  // antes de um diagnóstico novo, limpa o resultado anterior
  let base = s;
  if (a.texto.startsWith("=== Diagnostico dos LEDs")) base = { ...s, diagLeds: Array(6).fill(null) };
  const e = parseLinhaHardware(a.texto);
  return { ...(e ? aplicar(base, e, a.hora) : base), log };
}

/** Liga a aba de testes a uma FonteHardware e devolve o estado e o enviar(). */
export function useHardware(fonte: FonteHardware | null) {
  const [estado, despachar] = useReducer(reduzir, INICIAL);
  const [origem, setOrigem] = useState("");

  useEffect(() => {
    if (!fonte) return;
    return fonte.iniciar({
      aoReceberLinha: (texto) => despachar({ tipo: "linha", texto, hora: Date.now() }),
      aoMudarConexao: (conexao) => despachar({ tipo: "conexao", conexao }),
      aoMudarOrigem: setOrigem,
    });
  }, [fonte]);

  const enviar = useCallback(
    (comando: string) => {
      despachar({ tipo: "linha", texto: comando, hora: Date.now(), enviada: true });
      fonte?.enviar(comando);
    },
    [fonte],
  );

  return { estado, enviar, origem };
}
