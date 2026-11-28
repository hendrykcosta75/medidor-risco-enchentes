// Bridge entre o Arduino (USB serial) e o navegador (WebSocket).
//
// Lê a serial linha por linha e repassa cada linha, sem mexer nela, para todo
// navegador conectado em ws://127.0.0.1:8787. No caminho contrário, repassa os
// comandos da aba Saúde (um caractere, como no Monitor Serial) para o Uno.
// Quem interpreta as linhas é o próprio painel (lib/protocolo.ts e
// lib/hardware/protocolo.ts), então o bridge serve para os dois sketches.
//
//   node bridge/index.mjs                 procura a porta do Uno sozinho
//   PORTA=/dev/ttyACM0 node bridge/...    usa essa porta
//   PORTA=COM3 node bridge/...            (Windows)
//   MOCK=1 node bridge/index.mjs          sem Arduino: simula o medidor_enchentes
//   MOCK=teste node bridge/index.mjs      sem Arduino: simula o teste_hardware
//   node bridge/index.mjs --mock          igual a MOCK=1 (útil no Windows)
//
// A serial é lida por bridge/serial_helper.py (Python 3 + pyserial). Uma vez:
//   npm run bridge:setup                  cria dashboard/.venv e instala o pyserial
// O bridge usa o Python da .venv; sem ela, python3 (py -3 no Windows) ou PYTHON=...
//
// Mensagens no WebSocket (JSON):
//   bridge → navegador  { tipo: "linha", texto, hora }
//                       { tipo: "conexao", estado: "procurando" | "conectado" | "desconectado", porta, mock }
//                       { tipo: "cenario", id, titulo, passo, total, estado: "tocando" | "fim" | "automatico" | "indisponivel", nota }
//   navegador → bridge  { tipo: "comando", texto }
//                       { tipo: "cenario", acao: "tocar", id } | { tipo: "cenario", acao: "parar" }
//                       { tipo: "alertas", acao: "adicionar" | "remover", email } | { acao: "simulados", valor } | { acao: "teste" }
//   bridge → navegador  { tipo: "alertas", destinatarios, dispararSimulados, simulado, ultimoEnvio, ... }
//                       { tipo: "alertas-erro", texto }   (só para quem pediu)
// Os cenários (aba Simulação) só tocam com MOCK=1: com o Arduino de verdade, o
// bridge responde "indisponivel" e não mistura dados inventados com os reais.

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { iniciarMock } from "./mock.mjs";
import { acharCenario } from "./cenarios.mjs";
import { criarAlertas } from "./alertas.mjs";

const BAUD = Number(process.env.BAUD ?? 9600);
const WS_PORTA = Number(process.env.WS_PORTA ?? 8787);
const PORTA_FIXA = process.env.PORTA || null;
const MOCK = process.argv.includes("--mock") ? "1" : process.env.MOCK || "";
const TENTAR_DE_NOVO_MS = 2000;
const HISTORICO = 60; // linhas reenviadas a quem acabou de conectar


const log = (...a) => console.log(`[bridge ${new Date().toLocaleTimeString("pt-BR")}]`, ...a);

// ---------- WebSocket ----------

const wss = new WebSocketServer({ port: WS_PORTA, host: "127.0.0.1" });
const historico = [];
let conexao = { tipo: "conexao", estado: "procurando", porta: null, mock: MOCK || null };

function transmitir(msg) {
  const dados = JSON.stringify(msg);
  for (const c of wss.clients) if (c.readyState === 1) c.send(dados);
}

function mudarConexao(estado, porta = conexao.porta) {
  if (estado === conexao.estado && porta === conexao.porta) return;
  conexao = { ...conexao, estado, porta };
  transmitir(conexao);
}

// alertas por email (bridge/alertas.mjs): cada linha DADOS passa pela regra
let ultimaLeitura = null;
const alertas = criarAlertas({ simulado: !!MOCK, aoMudar: (e) => transmitir(e), log });

function lerDados(texto) {
  const p = texto.trim().split(";");
  if (p[0] !== "DADOS" || p.length < 7) return null;
  const [nivelCm, nivelPct, volumeL, chuvaPct, indice, faixa] = p.slice(1, 7).map((c) => Number(String(c).trim().split(/\s+/)[0]));
  if (![nivelCm, nivelPct, chuvaPct, indice, faixa].every(Number.isFinite) || faixa < 1 || faixa > 6) return null;
  return { nivelCm, nivelPct, volumeL, chuvaPct, indice, faixa };
}

function aoReceberLinha(texto) {
  const msg = { tipo: "linha", texto: texto.replace(/\r$/, ""), hora: Date.now() };
  const leitura = lerDados(msg.texto);
  if (leitura) {
    ultimaLeitura = leitura;
    alertas.aoLer(leitura);
  }
  historico.push(msg);
  if (historico.length > HISTORICO) historico.shift();
  transmitir(msg);
}

let enviarParaPlaca = () => false;
let mock = null;
let cenario = { tipo: "cenario", id: null, estado: MOCK && MOCK !== "teste" ? "automatico" : "indisponivel" };

function mudarCenario(estado) {
  cenario = { tipo: "cenario", ...estado };
  transmitir(cenario);
}

function pedidoCenario(ws, msg) {
  if (!mock?.tocarCenario) {
    const motivo = MOCK === "teste" ? "o bridge está simulando o teste_hardware (MOCK=teste)" : "o bridge está ligado no Arduino de verdade";
    ws.send(JSON.stringify({ tipo: "cenario", id: null, estado: "indisponivel", motivo }));
    return;
  }
  if (msg.acao === "parar") return mock.pararCenario();
  const c = acharCenario(String(msg.id));
  if (!c) return log("cenário desconhecido:", JSON.stringify(msg.id));
  log(`cenário "${c.titulo}" (${c.id})`);
  mock.tocarCenario(c);
}

wss.on("connection", (ws) => {
  ws.send(JSON.stringify(conexao));
  ws.send(JSON.stringify(cenario));
  alertas.pronto.then(() => ws.readyState === 1 && ws.send(JSON.stringify(alertas.estado())));
  for (const m of historico) ws.send(JSON.stringify(m));
  ws.on("message", (bruto) => {
    let msg;
    try {
      msg = JSON.parse(String(bruto));
    } catch {
      return;
    }
    if (msg?.tipo === "cenario") return pedidoCenario(ws, msg);
    if (msg?.tipo === "alertas") {
      alertas
        .comando(msg, ultimaLeitura)
        .then((erro) => erro && ws.send(JSON.stringify({ tipo: "alertas-erro", texto: erro })))
        .catch((e) => ws.send(JSON.stringify({ tipo: "alertas-erro", texto: "Não consegui salvar data/emails.json: " + e.message })));
      return;
    }
    if (msg?.tipo !== "comando" || typeof msg.texto !== "string") return;
    const texto = msg.texto.slice(0, 64);
    if (!enviarParaPlaca(texto)) log("comando ignorado, sem placa:", JSON.stringify(texto));
  });
});

wss.on("listening", () => log(`WebSocket em ws://127.0.0.1:${WS_PORTA}`));
wss.on("error", (e) => {
  if (e.code === "EADDRINUSE") log(`a porta ${WS_PORTA} já está em uso: outro bridge rodando? (WS_PORTA=8788 muda)`);
  else log("erro no WebSocket:", e.message);
  process.exit(1);
});

// ---------- serial ----------
// A porta é lida por bridge/serial_helper.py (pyserial), um processo filho:
// o serialport do Node entregava as linhas atrasadas e amontoadas no macOS.
// O helper manda cada linha do Uno pelo stdout, mais linhas "#estado ..." e
// "#log ..."; os comandos vão pelo stdin, um JSON por linha.

const HELPER = fileURLToPath(new URL("./serial_helper.py", import.meta.url));
const WIN = process.platform === "win32";

function acharPython() {
  if (process.env.PYTHON) return { cmd: process.env.PYTHON, args: [] };
  const venv = fileURLToPath(new URL(WIN ? "../.venv/Scripts/python.exe" : "../.venv/bin/python3", import.meta.url));
  if (existsSync(venv)) return { cmd: venv, args: [] };
  return WIN ? { cmd: "py", args: ["-3"] } : { cmd: "python3", args: [] };
}

function conectar() {
  const py = acharPython();
  const args = [...py.args, "-u", HELPER, "--baud", String(BAUD), ...(PORTA_FIXA ? ["--porta", PORTA_FIXA] : [])];
  const filho = spawn(py.cmd, args, { stdio: ["pipe", "pipe", "inherit"] });
  let semPyserial = false;
  let semPython = false;

  createInterface({ input: filho.stdout }).on("line", (l) => {
    if (!l.startsWith("#")) return aoReceberLinha(l);
    const [tipo, ...resto] = l.slice(1).split(" ");
    const valor = resto.join(" ");
    if (tipo === "estado") {
      const [estado, ...caminho] = resto;
      const porta = caminho.join(" ") || null;
      if (estado === "conectado") log(`conectado em ${porta} a ${BAUD} baud (o Uno reinicia ao abrir a porta)`);
      if (estado === "procurando") log("nenhum Arduino encontrado; procurando a cada 2 s (PORTA=... força uma porta)");
      mudarConexao(estado, porta);
    } else if (tipo === "log") log(valor);
    else if (tipo === "erro" && valor === "pyserial") {
      semPyserial = true;
      log(`falta o pyserial no Python (${py.cmd}). Rodem: npm run bridge:setup`);
    } else aoReceberLinha(l); // uma linha do Uno que por acaso começa com "#"
  });

  enviarParaPlaca = (texto) => {
    if (conexao.estado !== "conectado" || !filho.stdin.writable) return false;
    filho.stdin.write(JSON.stringify(texto) + "\n");
    return true;
  };

  filho.on("error", (e) => {
    if (e.code === "ENOENT") {
      semPython = true;
      enviarParaPlaca = () => false;
      mudarConexao("desconectado", null);
      return log(`não achei o Python (${py.cmd}). Instalem o Python 3 e rodem: npm run bridge:setup`);
    }
    log("erro ao rodar o leitor da serial:", e.message);
  });
  filho.on("exit", (codigo, sinal) => {
    enviarParaPlaca = () => false;
    mudarConexao("desconectado", conexao.porta);
    if (encerrando) return;
    if (semPyserial || semPython) return; // sem pyserial ou sem Python: não adianta insistir
    log(`o leitor da serial saiu (${sinal ?? "código " + codigo}); tentando de novo em 2 s`);
    setTimeout(conectar, TENTAR_DE_NOVO_MS);
  });
  helper = filho;
}

let helper = null;
let encerrando = false;

// ---------- início ----------

if (MOCK) {
  log(`modo MOCK=${MOCK}: sem Arduino, simulando o ${MOCK === "teste" ? "teste_hardware" : "medidor_enchentes"}`);
  mock = iniciarMock(MOCK === "teste" ? "teste" : "medidor", aoReceberLinha, mudarCenario);
  enviarParaPlaca = mock.enviar;
  mudarConexao("conectado", "mock");
} else {
  conectar();
}

for (const sinal of ["SIGINT", "SIGTERM"]) {
  process.on(sinal, () => {
    encerrando = true;
    helper?.kill();
    wss.close();
    process.exit(0);
  });
}
