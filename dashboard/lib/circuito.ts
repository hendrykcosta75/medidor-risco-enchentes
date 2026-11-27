// Ligações do circuito real (README e medidor_enchentes.ino). Os ids são os
// mesmos das peças da figura 3D (public/esquema/circuito.html), para a tabela
// da aba Esquema e a figura destacarem a mesma peça.

export interface Peca {
  id: string;
  nome: string;
  /** cor do fio ou da peça, para a bolinha da tabela */
  cor: string;
  ligacoes: [string, string][];
  obs?: string;
}

export const PECAS: Peca[] = [
  { id: "arduino", nome: "Arduino Uno", cor: "#1f6f9e", ligacoes: [["D2–D7", "LEDs"], ["D8", "buzzer"], ["D9/D10", "HC-SR04"], ["A0", "chuva"]] },
  { id: "hcsr04", nome: "Ultrassônico HC-SR04", cor: "#2f6fd6", ligacoes: [["VCC", "5V"], ["TRIG", "D9"], ["ECHO", "D10"], ["GND", "GND"]] },
  { id: "modulo", nome: "Módulo do sensor de chuva", cor: "#e9e3d3", ligacoes: [["VCC", "5V"], ["GND", "GND"], ["AO", "A0"]], obs: "DO sem uso" },
  { id: "placa", nome: "Placa de chuva YL-83", cor: "#9a9a9a", ligacoes: [["2 fios", "módulo"]] },
  { id: "buzzer", nome: "Buzzer ativo", cor: "#8e5cc9", ligacoes: [["+", "D8"], ["−", "GND"]] },
  { id: "led1", nome: "LED 1 · verde", cor: "#22c55e", ligacoes: [["anodo", "330 Ω → D7"]] },
  { id: "led2", nome: "LED 2 · verde", cor: "#22c55e", ligacoes: [["anodo", "330 Ω → D6"]] },
  { id: "led3", nome: "LED 3 · amarelo", cor: "#facc15", ligacoes: [["anodo", "330 Ω → D5"]] },
  { id: "led4", nome: "LED 4 · laranja", cor: "#f97316", ligacoes: [["anodo", "330 Ω → D4"]] },
  { id: "led5", nome: "LED 5 · vermelho", cor: "#ef4444", ligacoes: [["anodo", "330 Ω → D3"]] },
  { id: "led6", nome: "LED 6 · vermelho, pisca", cor: "#ef4444", ligacoes: [["anodo", "330 Ω → D2"]] },
  { id: "trilhos", nome: "Trilhos da protoboard", cor: "#d62f2f", ligacoes: [["5V do Uno", "trilho +"], ["GND do Uno", "trilho −"]], obs: "catodos dos LEDs no trilho − do outro lado" },
  { id: "jumper", nome: "Jumper do GND", cor: "#2f6fd6", ligacoes: [["GND do lado do Uno", "GND do lado dos LEDs"]] },
  { id: "energia", nome: "Alimentação", cor: "#b9b3a6", ligacoes: [["USB", "notebook"], ["P4", "fonte 9 V / 1 A"]] },
];
