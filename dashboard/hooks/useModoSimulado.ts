"use client";

import { useEffect, useState } from "react";

/**
 * Lê ?simulada da URL depois de montar (no servidor não há URL). Devolve
 * null até saber, para a página só criar a fonte certa uma vez.
 */
export function useModoSimulado(): boolean | null {
  const [simulada, setSimulada] = useState<boolean | null>(null);
  useEffect(() => setSimulada(new URLSearchParams(location.search).has("simulada")), []);
  return simulada;
}
