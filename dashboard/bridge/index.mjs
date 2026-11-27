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

import { SerialPort } from "serialport";
import { ReadlineParser } from "@serialport/parser-readline";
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

// placas comuns: Arduino oficial, clones com CH340, FTDI, CP210x
const FABRICANTES = ["2341", "2a03", "1a86", "0403", "10c4"];
const NOME_PROVAVEL = /usbmodem|usbserial|wchusbserial|ttyACM|ttyUSB/i;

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

async function acharPorta() {
  if (PORTA_FIXA) return PORTA_FIXA;
  const portas = await SerialPort.list();
  const placa =
    portas.find((p) => FABRICANTES.includes(String(p.vendorId ?? "").toLowerCase())) ??
    portas.find((p) => NOME_PROVAVEL.test(p.path));
  if (!placa) return null;
  // no macOS o /dev/tty.* espera o sinal de portadora; o /dev/cu.* não
  return process.platform === "darwin" ? placa.path.replace("/dev/tty.", "/dev/cu.") : placa.path;
}

let avisouProcura = false;

async function conectar() {
  let caminho;
  try {
    caminho = await acharPorta();
  } catch (e) {
    log("não consegui listar as portas:", e.message);
  }
  if (!caminho) {
    if (!avisouProcura) log("nenhum Arduino encontrado; procurando a cada 2 s (PORTA=... força uma porta)");
    avisouProcura = true;
    mudarConexao("procurando", null);
    return setTimeout(conectar, TENTAR_DE_NOVO_MS);
  }
  avisouProcura = false;

  const porta = new SerialPort({ path: caminho, baudRate: BAUD, autoOpen: false });
  porta.open((erro) => {
    if (erro) {
      log(`não abriu ${caminho}: ${erro.message}`);
      if (/busy|access denied|resource busy|permission/i.test(erro.message))
        log("outro programa está usando a porta (Monitor Serial da IDE, outro bridge?). Feche e eu tento de novo.");
      mudarConexao("desconectado", caminho);
      return setTimeout(conectar, TENTAR_DE_NOVO_MS);
    }
    log(`conectado em ${caminho} a ${BAUD} baud (o Uno reinicia ao abrir a porta)`);
    mudarConexao("conectado", caminho);
    const leitor = porta.pipe(new ReadlineParser({ delimiter: "\n" }));
    leitor.on("data", aoReceberLinha);
    enviarParaPlaca = (texto) => {
      porta.write(texto);
      return true;
    };
  });
  porta.on("close", () => {
    log(`porta ${caminho} fechou (cabo solto?)`);
    enviarParaPlaca = () => false;
    mudarConexao("desconectado", caminho);
    setTimeout(conectar, TENTAR_DE_NOVO_MS);
  });
  porta.on("error", (e) => log("erro na serial:", e.message));
}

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
    wss.close();
    process.exit(0);
  });
}
