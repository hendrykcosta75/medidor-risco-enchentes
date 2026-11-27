// Ícones das peças do circuito, no mesmo traço do LED da aba Saúde: formas
// chapadas da peça de verdade, com contorno fino da própria cor.

const CONTORNO = "#0F2540";

function Svg({ children, rotulo }: { children: React.ReactNode; rotulo: string }) {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0 overflow-visible" role="img" aria-label={rotulo}>
      {children}
    </svg>
  );
}

/** LED de 5 mm de pé: cúpula, aba e as duas pernas. */
function IconeLed({ cor }: { cor: string }) {
  return (
    <Svg rotulo="LED">
      <path d="M14 22v8M18 22v6" stroke="#9AA6B8" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M10.5 21V9.5a5.5 5.5 0 0 1 11 0V21z" fill={cor} stroke={cor} strokeWidth="1" />
      <rect x="9.5" y="20.2" width="13" height="2.4" rx=".8" fill={cor} />
      <path d="M13 17.5V10a3 3 0 0 1 2-2.8" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="1.3" strokeLinecap="round" />
    </Svg>
  );
}

/** Uno de cima: placa azul, USB prata, P4 preto, chip e header. */
function IconeArduino() {
  return (
    <Svg rotulo="Arduino Uno">
      <rect x="4" y="7" width="25" height="19" rx="2" fill="#1F6F9E" stroke={CONTORNO} strokeOpacity=".35" />
      <rect x="1.5" y="9" width="7" height="6" rx=".8" fill="#C6CCCE" stroke={CONTORNO} strokeOpacity=".4" />
      <rect x="2" y="18" width="6" height="5" rx=".8" fill="#2B2825" />
      <rect x="15" y="16" width="11" height="3.6" rx=".6" fill="#2B2825" />
      <rect x="11" y="8.4" width="16" height="2" rx=".5" fill="#2B2825" />
      <rect x="13" y="22.4" width="13" height="2" rx=".5" fill="#2B2825" />
      <circle cx="12" cy="17.5" r="1.1" fill="#E8F4FB" />
    </Svg>
  );
}

/** HC-SR04 de frente: placa azul e os dois sensores redondos. */
function IconeUltrassom() {
  return (
    <Svg rotulo="HC-SR04">
      <rect x="2" y="8" width="28" height="15" rx="1.6" fill="#2F6FB3" stroke={CONTORNO} strokeOpacity=".35" />
      {[9.5, 22.5].map((x) => (
        <g key={x}>
          <circle cx={x} cy="15.5" r="6" fill="#D5DADC" stroke={CONTORNO} strokeOpacity=".45" />
          <circle cx={x} cy="15.5" r="4.2" fill="#55524D" />
        </g>
      ))}
      <path d="M13 23v4M15 23v4M17 23v4M19 23v4" stroke="#9AA6B8" strokeWidth="1.2" strokeLinecap="round" />
    </Svg>
  );
}

/** Buzzer: cilindro preto com o furo e o "+" em cima. */
function IconeBuzzer() {
  return (
    <Svg rotulo="Buzzer">
      <path d="M13 25v5M19 25v5" stroke="#9AA6B8" strokeWidth="1.4" strokeLinecap="round" />
      <rect x="6" y="11" width="20" height="14" rx="3" fill="#2B2825" />
      <ellipse cx="16" cy="11" rx="10" ry="4.2" fill="#3A3632" />
      <ellipse cx="16" cy="11" rx="1.6" ry=".9" fill="#0D0C0B" />
      <path d="M8.8 4.5a10 10 0 0 1 14.4 0" fill="none" stroke="#E04A3C" strokeWidth="1.3" strokeLinecap="round" />
    </Svg>
  );
}

/** Módulo LM393: placa azul, potenciômetro e os 4 pinos. */
function IconeModulo() {
  return (
    <Svg rotulo="Módulo do sensor de chuva">
      <rect x="3" y="9" width="22" height="14" rx="1.4" fill="#2D5FB0" stroke={CONTORNO} strokeOpacity=".35" />
      <rect x="8" y="12" width="6" height="6" rx=".8" fill="#2C6BD6" stroke="#fff" strokeOpacity=".5" />
      <circle cx="11" cy="15" r="1.3" fill="#F2EFE7" />
      <rect x="16" y="13" width="5" height="4" rx=".5" fill="#2B2825" />
      <path d="M25 11h5M25 14h5M25 17h5M25 20h5" stroke="#9AA6B8" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="6" cy="20" r="1" fill="#43C25C" />
    </Svg>
  );
}

/** Placa de chuva: as trilhas em pente. */
function IconePlaca() {
  return (
    <Svg rotulo="Placa de chuva">
      <rect x="3" y="4" width="26" height="24" rx="1.6" fill="#A8543F" stroke={CONTORNO} strokeOpacity=".35" />
      <path d="M7 7v18M25 7v18M7 9h15M10 13h15M7 17h15M10 21h15" fill="none" stroke="#E7C9A0" strokeWidth="1.3" strokeLinecap="round" />
    </Svg>
  );
}

/** Pedaço de protoboard com o trilho vermelho e o azul. */
function IconeTrilhos() {
  return (
    <Svg rotulo="Trilhos da protoboard">
      <rect x="3" y="5" width="26" height="22" rx="2" fill="#F1EEE6" stroke={CONTORNO} strokeOpacity=".3" />
      <path d="M6 9h20" stroke="#D9443A" strokeWidth="1.2" />
      <path d="M6 23h20" stroke="#3B6FD4" strokeWidth="1.2" />
      {[12, 15, 18, 21].map((y) =>
        [8, 12, 16, 20, 24].map((x) => <rect key={`${x}-${y}`} x={x - 0.8} y={y - 0.8} width="1.6" height="1.6" fill="#4A4438" />),
      )}
    </Svg>
  );
}

/** Jumper: um fio com as duas pontas dupont. */
function IconeJumper({ cor }: { cor: string }) {
  return (
    <Svg rotulo="Jumper">
      <path d="M7 24C7 8 25 8 25 24" fill="none" stroke={CONTORNO} strokeWidth="3.6" strokeLinecap="round" />
      <path d="M7 24C7 8 25 8 25 24" fill="none" stroke={cor} strokeWidth="2.2" strokeLinecap="round" />
      <rect x="5" y="22" width="4" height="7" rx=".6" fill="#2B2825" />
      <rect x="23" y="22" width="4" height="7" rx=".6" fill="#2B2825" />
    </Svg>
  );
}

/** Plugue USB-B com o cabo. */
function IconeEnergia() {
  return (
    <Svg rotulo="Alimentação">
      <path d="M16 22v8" stroke="#3A3632" strokeWidth="3.4" strokeLinecap="round" />
      <rect x="9" y="11" width="14" height="12" rx="2" fill="#2B2825" />
      <rect x="11" y="3" width="10" height="9" rx="1" fill="#C6CCCE" stroke={CONTORNO} strokeOpacity=".4" />
      <rect x="13.2" y="5.2" width="5.6" height="4.4" rx=".5" fill="#55524D" />
    </Svg>
  );
}

export function IconePeca({ id, cor }: { id: string; cor: string }) {
  if (id.startsWith("led")) return <IconeLed cor={cor} />;
  switch (id) {
    case "arduino":
      return <IconeArduino />;
    case "hcsr04":
      return <IconeUltrassom />;
    case "buzzer":
      return <IconeBuzzer />;
    case "modulo":
      return <IconeModulo />;
    case "placa":
      return <IconePlaca />;
    case "trilhos":
      return <IconeTrilhos />;
    case "jumper":
      return <IconeJumper cor={cor} />;
    default:
      return <IconeEnergia />;
  }
}
