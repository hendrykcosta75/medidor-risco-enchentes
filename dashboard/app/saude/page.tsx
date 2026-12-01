"use client";

import { useMemo } from "react";
import {
  CardBuzzer,
  CardChuvaBruta,
  CardLeds,
  CardUltrassom,
  MonitorSerial,
} from "@/components/Saude";
import { Ceu } from "@/components/Ceu";
import { Topo } from "@/components/Topo";
import { useHardware } from "@/hooks/useHardware";
import { useModoSimulado } from "@/hooks/useModoSimulado";
import { HardwareSimulado } from "@/lib/hardware/simulado";
import { HardwareWebSocket } from "@/lib/hardware/websocket";

/**
 * Aba de saúde do hardware: acende os LEDs, bipa o buzzer e mostra as
 * leituras brutas dos sensores com os comandos de teste, que o
 * medidor_enchentes e o teste_hardware entendem igual. Fala com o Uno pelo
 * backend; com ?simulada usa o HardwareSimulado.
 */
export default function Saude() {
  const simulada = useModoSimulado();
  const fonte = useMemo(() => (simulada === null ? null : simulada ? new HardwareSimulado() : new HardwareWebSocket()), [simulada]);
  const { estado, enviar, origem } = useHardware(fonte);

  return (
    <>
      <Ceu faixa={null} />
      <main
        className="flex h-screen flex-col gap-6 p-6 2xl:gap-8 2xl:p-12"
        data-sem-dados={estado.conexao === "desconectado"}
      >
        <Topo
          nivelPct={45}
          ultimaAtualizacao={estado.ultimaLeitura}
          fonte={simulada ? "hardware simulado" : origem}
          aba="saude"
        />

        <div className="grid min-h-0 flex-1 grid-cols-[1.1fr_1fr_1fr] gap-4">
          <CardLeds
            leds={estado.leds}
            sequencia={estado.sequencia}
            diag={estado.diagLeds}
            enviar={enviar}
          />
          <div className="flex min-h-0 flex-col gap-4">
            <div className="min-h-0 flex-1">
              <CardUltrassom estado={estado} enviar={enviar} />
            </div>
            <CardBuzzer tocando={estado.buzzer} enviar={enviar} />
          </div>
          <div className="flex min-h-0 flex-col gap-4">
            <CardChuvaBruta adc={estado.chuvaAdc} />
            <div className="min-h-0 flex-1">
              <MonitorSerial log={estado.log} enviar={enviar} />
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
