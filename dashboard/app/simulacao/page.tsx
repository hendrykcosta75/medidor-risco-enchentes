"use client";

import { useMemo } from "react";
import { CENARIOS, rodarCenario } from "@/bridge/cenarios.mjs";
import { Ceu } from "@/components/Ceu";
import { CardAgora, CartaoCenario, type InfoCenario, type PassoPrevia } from "@/components/Simulacao";
import { Topo } from "@/components/Topo";
import { useCenarios } from "@/hooks/useCenarios";

/**
 * Aba Simulação: cenários prontos para testar o painel sem o Arduino. Cada
 * cartão pede ao bridge simulado (MOCK=1) que toque o cenário; o bridge manda
 * as linhas DADOS que o firmware mandaria (bridge/firmware.mjs), um segundo
 * por linha, e todo painel aberto recebe.
 */
export default function Simulacao() {
  const { conexao, origem, cenario, leitura, ultimaAtualizacao, tocar, voltarAoAutomatico } = useCenarios();

  // a prévia de cada cartão roda o mesmo firmware.mjs que o bridge usa
  const cenarios: InfoCenario[] = useMemo(
    () =>
      CENARIOS.map((c) => ({
        id: c.id,
        titulo: c.titulo,
        resumo: c.resumo,
        testa: c.testa,
        previa: rodarCenario(c) as PassoPrevia[],
      })),
    [],
  );

  const podeTocar = conexao === "conectado" && cenario.estado !== "indisponivel";
  const motivo =
    conexao !== "conectado" && origem === "bridge desligado"
      ? "O bridge está desligado. Rodem npm run dev:mock na pasta dashboard."
      : (cenario.motivo ??
        (origem.startsWith("Arduino") || origem === "bridge sem Arduino"
          ? "O bridge está ligado no Arduino de verdade. Os cenários só tocam no bridge simulado (npm run dev:mock), para não misturar dados inventados com os reais."
          : origem.includes("MOCK=teste")
            ? "O bridge está simulando o teste_hardware. Rodem npm run dev:mock."
            : origem.includes("MOCK=1")
              ? "Este bridge simulado não conhece os cenários: reiniciem o npm run dev:mock para carregar a versão nova."
              : "Esperando o bridge."));
  const tituloAtual = cenarios.find((c) => c.id === cenario.id)?.titulo ?? null;

  return (
    <>
      <Ceu faixa={leitura?.faixa ?? null} />
      <main className="flex h-screen flex-col gap-6 p-6 2xl:gap-8 2xl:p-12">
        <Topo
          nivelPct={leitura?.nivelPct ?? 45}
          ultimaAtualizacao={ultimaAtualizacao}
          fonte={origem}
          aba="simulacao"
        />

        {/* só aparece quando os cenários não podem tocar, para dizer o porquê */}
        {!podeTocar && <p className="-mt-2 text-[13px] font-medium text-white 2xl:-mt-4 2xl:text-[15px]">{motivo}</p>}

        <div className="grid min-h-0 flex-1 grid-cols-4 grid-rows-2 gap-4">
          {cenarios.map((c, i) => (
            <CartaoCenario
              key={c.id}
              numero={i + 1}
              info={c}
              estado={cenario}
              podeTocar={podeTocar}
              motivo={motivo}
              tocar={tocar}
              parar={voltarAoAutomatico}
            />
          ))}
          <CardAgora
            leitura={leitura}
            ultimaAtualizacao={ultimaAtualizacao}
            estado={cenario}
            titulo={tituloAtual}
            parar={voltarAoAutomatico}
          />
        </div>
      </main>
    </>
  );
}
