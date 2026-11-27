"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { conectarBridge, type ComandoAlertas, type EstadoAlertas } from "@/lib/bridge/cliente";

/** Estado dos alertas por email e os comandos (a lista mora no bridge, em data/emails.json). */
export function useAlertas() {
  const [estado, setEstado] = useState<EstadoAlertas | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const bridge = useRef<ReturnType<typeof conectarBridge> | null>(null);

  useEffect(() => {
    const b = conectarBridge({
      aoReceberLinha() {},
      aoMudarConexao(c) {
        if (c === "desconectado") setEstado(null);
      },
      aoMudarAlertas(e) {
        setEstado(e);
        setErro(null);
      },
      aoErroAlertas: setErro,
    });
    bridge.current = b;
    return () => b.parar();
  }, []);

  const comando = useCallback((cmd: ComandoAlertas) => {
    setErro(null);
    if (!bridge.current?.alertas(cmd)) setErro("O bridge não está conectado.");
  }, []);

  return { estado, erro, comando };
}
