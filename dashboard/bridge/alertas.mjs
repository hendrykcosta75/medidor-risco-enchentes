// Alertas por email. Ficam no bridge porque ele vê toda linha DADOS, mesmo
// com o painel fechado. Regra:
//   - email ao subir para a faixa 5 (perigo) e ao entrar na 6 (transbordo);
//   - a mesma faixa só repete depois de 10 minutos;
//   - email de "voltou ao normal" quando cai para a faixa 2 ou menos depois
//     de um alerta;
//   - com dados simulados (MOCK) só dispara se o interruptor estiver ligado.
// A lista de destinatários fica em data/emails.json (fora do git) e é criada
// vazia se não existir. Erro de SMTP vai para o painel e não derruba nada.
//
//   SMTP_HOST (padrão 100.86.104.12), SMTP_PORT (25), EMAIL_REMETENTE
//   (alerta@medidor.entelechy.com.br), PAINEL_URL (http://localhost:3000)
//   EMAIL_TRANSPORTE=json  não envia nada: só registra (para testar)

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import nodemailer from "nodemailer";

const PASTA = new URL("../data/", import.meta.url);
const ARQ_EMAILS = new URL("emails.json", PASTA);
const ARQ_CONFIG = new URL("alertas.json", PASTA);

const SMTP_HOST = process.env.SMTP_HOST || "100.86.104.12";
const SMTP_PORT = Number(process.env.SMTP_PORT || 25);
const REMETENTE = process.env.EMAIL_REMETENTE || "alerta@medidor.entelechy.com.br";
const PAINEL_URL = process.env.PAINEL_URL || "http://localhost:3000";
const FALSO = process.env.EMAIL_TRANSPORTE === "json";
const ESPERA_MS = Number(process.env.ALERTA_ESPERA_MS || 10 * 60 * 1000);

const NOMES = { 1: "normal", 2: "normal, subindo", 3: "atenção", 4: "alerta", 5: "perigo", 6: "transbordo" };
const EMAIL_OK = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[a-z]{2,}$/i;

const transporte = FALSO
  ? nodemailer.createTransport({ jsonTransport: true })
  : nodemailer.createTransport({ host: SMTP_HOST, port: SMTP_PORT, secure: false, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 15000 });

async function lerJson(arq, padrao) {
  try {
    return JSON.parse(await readFile(arq, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") {
      await mkdir(PASTA, { recursive: true });
      await writeFile(arq, JSON.stringify(padrao, null, 2) + "\n");
      return padrao;
    }
    throw e;
  }
}

const hora = (t) => new Date(t).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "medium" });
const escapar = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// cores das faixas (as mesmas de lib/faixas.ts): traço e texto sobre branco
const CORES = {
  1: ["#10B981", "#047857"], 2: ["#84CC16", "#4D7C0F"], 3: ["#EAB308", "#A16207"],
  4: ["#F97316", "#C2410C"], 5: ["#EF4444", "#B91C1C"], 6: ["#DC2626", "#B91C1C"],
};
const EQUIPE = ["Filipe Sena Oliveira", "Hendryk de Oliveira Costa", "Arthur Cauã Ribeiro Alves", "Artur Almeida", "Kalyl Vinicius de Lima Peixoto", "Cristian Rafael de Souza Freitas"];
const LOGO = fileURLToPath(new URL("./email/logo.png", import.meta.url));

/**
 * Assunto, texto, HTML e anexos de um email. tipo: "alerta" | "normal" | "teste".
 * O HTML segue o painel: céu azul, a logo do título enchendo de água, um
 * cartão de destaque na cor da faixa com o índice grande, os números, a fileira
 * dos 6 LEDs com o atual aceso, o que fazer e o botão do painel. Tabelas com
 * estilo inline (Gmail, Outlook, celular), fontes do sistema, logo anexada
 * (cid:logo) e cores fixas que continuam legíveis no tema escuro.
 */
export function montarEmail(tipo, leitura, quando = Date.now(), simulado = false) {
  const f = leitura?.faixa;
  const nome = f ? NOMES[f][0].toUpperCase() + NOMES[f].slice(1) : "";
  const assunto =
    tipo === "teste"
      ? "[Medidor de Enchente] Email de teste"
      : tipo === "normal"
        ? `[Medidor de Enchente] Voltou ao normal (faixa ${f})`
        : `[Medidor de Enchente] Faixa ${f} — ${NOMES[f]}`;
  const rotulo = tipo === "teste" ? "Email de teste" : tipo === "normal" ? "Voltou ao normal" : "Alerta de enchente";
  const abertura =
    tipo === "teste"
      ? "Os alertas do painel estão chegando neste endereço."
      : tipo === "normal"
        ? "O rio baixou e o risco voltou ao normal."
        : f === 6
          ? "O rio passou do nível máximo do reservatório."
          : "O risco de enchente entrou na faixa de perigo.";
  const acao =
    tipo === "teste"
      ? "Nada a fazer: é só um teste. Quando o rio chegar à faixa 5 ou 6, vocês recebem um email como este."
      : tipo === "normal"
        ? "Nada a fazer agora. O painel continua acompanhando e avisa se o risco subir de novo."
        : f === 6
          ? "Confiram a maquete agora e acompanhem o painel: o buzzer está tocando e o LED vermelho piscando."
          : "Acompanhem o painel de perto: se o rio continuar subindo, a próxima faixa é o transbordo.";
  const n1 = (v) => v.toFixed(1).replace(".", ",");
  const numeros = leitura
    ? [
        ["Nível do rio", `${n1(leitura.nivelCm)} cm`, `${leitura.nivelPct}% da altura`],
        ["Chuva", `${leitura.chuvaPct}%`, leitura.chuvaPct === 0 ? "sem chuva" : leitura.chuvaPct < 35 ? "fraca" : leitura.chuvaPct < 70 ? "moderada" : "forte"],
        ["Volume", `${Number.isFinite(leitura.volumeL) ? leitura.volumeL.toFixed(2).replace(".", ",") : "–"} L`, "no reservatório"],
        ["Horário", new Date(quando).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }), new Date(quando).toLocaleDateString("pt-BR")],
      ]
    : [["Horário", hora(quando), ""]];
  const aviso = simulado ? "Dados simulados (demonstração), não são do rio de verdade." : "";
  const text = [
    `${rotulo.toUpperCase()}: ${abertura}`,
    "",
    leitura ? `Faixa ${f} · ${nome} — índice ${leitura.indice}%` : null,
    ...numeros.map(([k, v, d]) => `${k}: ${v}${d ? ` (${d})` : ""}`),
    "",
    acao,
    aviso ? `\n${aviso}` : null,
    "",
    `Abrir o painel: ${PAINEL_URL}`,
    "",
    "Medidor de Risco de Enchentes · Introdução à Engenharia da Computação · IC/UFAL",
    "Vocês recebem este email porque estão na lista de alertas do painel.",
  ]
    .filter((x) => x !== null)
    .join("\n");

  const [cor, corTexto] = leitura ? CORES[f] : ["#0EA5E9", "#0369A1"];
  const corTitulo = tipo === "teste" ? "#0f2540" : corTexto;
  const fonte = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  // fileira dos 6 LEDs: o da faixa atual aceso, os outros apagados (claros)
  const leds = leitura
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:18px"><tr>${[1, 2, 3, 4, 5, 6]
        .map((k) => {
          const aceso = k === f;
          return `<td align="center" style="padding:0 7px 0 0"><div style="width:22px;height:22px;border-radius:50%;background:${aceso ? CORES[k][0] : CORES[k][0] + "40"};border:2px solid ${aceso ? CORES[k][1] : CORES[k][0] + "55"}"></div><div style="margin-top:4px;font-size:11px;line-height:1;color:${aceso ? CORES[k][1] : "#8a9ab3"};font-weight:${aceso ? 700 : 400}">${k}</div></td>`;
        })
        .join("")}</tr></table>`
    : "";
  const destaque = leitura
    ? `<tr><td style="padding:0 28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${cor}1a" style="background:${cor}1a;border-radius:20px"><tr><td style="padding:20px 22px">
<p style="margin:0;font-size:14px;font-weight:700;color:${corTexto}">Faixa ${f} · ${escapar(nome)}</p>
<p style="margin:6px 0 0;font-size:60px;line-height:1;font-weight:600;letter-spacing:-1.5px;color:#0f2540">${leitura.indice}<span style="font-size:24px;font-weight:400;color:#52678a">%</span></p>
<p style="margin:6px 0 0;font-size:13px;color:#52678a">índice de risco = nível ${leitura.nivelPct} + chuva ${Math.round(leitura.chuvaPct * 0.3)}${leitura.nivelPct + Math.round(leitura.chuvaPct * 0.3) > 100 ? " (limitado a 100)" : ""}</p>
${leds}
</td></tr></table></td></tr>`
    : "";
  const celulas = numeros
    .map(
      ([k, v, d]) =>
        `<td width="25%" valign="top" style="padding:14px 6px 0 0"><p style="margin:0;font-size:12px;color:#52678a">${escapar(k)}</p><p style="margin:3px 0 0;font-size:18px;font-weight:600;color:#0f2540;white-space:nowrap">${escapar(v)}</p>${d ? `<p style="margin:2px 0 0;font-size:12px;color:#8a9ab3">${escapar(d)}</p>` : ""}</td>`,
    )
    .join("");

  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${escapar(assunto)}</title>
<style>@media (max-width:620px){.cartao{border-radius:20px!important}.pad{padding-left:20px!important;padding-right:20px!important}.num td{display:inline-block!important;width:48%!important}}</style></head>
<body style="margin:0;padding:0;background:#dcefff;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden">${escapar(rotulo)}: ${escapar(abertura)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#2f86e8" style="background:#2f86e8;background-image:linear-gradient(180deg,#1a63c4 0%,#2f86e8 22%,#5aa7f2 45%,#a9d2fb 78%,#dcefff 100%)">
<tr><td align="center" style="padding:32px 12px 40px;font-family:${fonte}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td align="center" style="padding:4px 8px 26px"><img src="cid:logo" width="520" alt="Medidor de Enchente" style="display:block;width:100%;max-width:520px;height:auto;border:0"></td></tr>
<tr><td class="cartao" bgcolor="#ffffff" style="background:#ffffff;border-radius:28px;color:#0f2540">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td class="pad" style="padding:28px 28px 18px">
<p style="margin:0;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#52678a">${escapar(rotulo)}</p>
<p style="margin:8px 0 0;font-size:20px;line-height:1.35;font-weight:600;color:${corTitulo}">${escapar(abertura)}</p>
</td></tr>
${destaque}
<tr><td class="pad" style="padding:6px 28px 0"><table role="presentation" class="num" width="100%" cellpadding="0" cellspacing="0"><tr>${celulas}</tr></table></td></tr>
<tr><td class="pad" style="padding:20px 28px 0"><p style="margin:0;padding:14px 16px;border-radius:16px;background:#f2f6fb;font-size:14px;line-height:1.5;color:#34496a">${escapar(acao)}${aviso ? `<br><span style="font-size:12.5px;color:#52678a">${escapar(aviso)}</span>` : ""}</p></td></tr>
<tr><td class="pad" style="padding:20px 28px 28px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#0f2540" style="border-radius:999px;background:#0f2540"><a href="${escapar(PAINEL_URL)}" style="display:inline-block;padding:13px 22px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px">Abrir painel</a></td></tr></table>
</td></tr></table>
</td></tr>
<tr><td align="center" style="padding:20px 16px 0;font-size:12px;line-height:1.6;color:#34496a">
<strong style="color:#0f2540">Medidor de Risco de Enchentes</strong> · Introdução à Engenharia da Computação · IC/UFAL<br>
${EQUIPE.join(" · ")}<br>
<span style="color:#52678a">Vocês recebem este email porque estão na lista de alertas do painel. Para sair, peçam para tirar o endereço da lista.</span>
</td></tr>
</table></td></tr></table></body></html>`;
  return { assunto, text, html, attachments: [{ filename: "logo.png", path: LOGO, cid: "logo", contentDisposition: "inline" }] };
}

/**
 * Cria o gerenciador de alertas. aoMudar(estado) recebe o estado público
 * (destinatários, interruptor, último envio, último erro) para o bridge
 * repassar ao painel.
 */
export function criarAlertas({ simulado, aoMudar, log }) {
  let emails = [];
  let dispararSimulados = false;
  let ultimoEnvio = null; // { quando, assunto, ok, para, erro? }
  let enviando = false;
  let faixaAnterior = null;
  let emAlerta = false;
  const enviadoEm = {}; // faixa -> horário do último email dela

  const estado = () => ({
    tipo: "alertas",
    destinatarios: emails,
    dispararSimulados,
    simulado: !!simulado,
    transporte: FALSO ? "teste (nada é enviado)" : `${SMTP_HOST}:${SMTP_PORT}`,
    remetente: REMETENTE,
    enviando,
    ultimoEnvio,
  });
  const avisar = () => aoMudar(estado());

  const pronto = (async () => {
    try {
      const lista = await lerJson(ARQ_EMAILS, []);
      emails = Array.isArray(lista) ? lista.filter((e) => typeof e === "string" && EMAIL_OK.test(e)) : [];
      const cfg = await lerJson(ARQ_CONFIG, { dispararSimulados: false });
      dispararSimulados = cfg?.dispararSimulados === true;
    } catch (e) {
      log("não consegui ler data/emails.json:", e.message);
    }
    avisar();
  })();

  const salvar = () => writeFile(ARQ_EMAILS, JSON.stringify(emails, null, 2) + "\n");

  async function enviar(tipo, leitura) {
    if (!emails.length) {
      ultimoEnvio = { quando: Date.now(), assunto: null, ok: false, para: 0, erro: "Nenhum email na lista." };
      avisar();
      return;
    }
    const { assunto, text, html, attachments } = montarEmail(tipo, leitura, Date.now(), simulado);
    enviando = true;
    avisar();
    try {
      const r = await transporte.sendMail({ from: `Medidor de Enchente <${REMETENTE}>`, to: emails, subject: assunto, text, html, attachments });
      ultimoEnvio = { quando: Date.now(), assunto, ok: true, para: emails.length };
      log(`email enviado (${assunto}) para ${emails.length} destinatário(s)${FALSO ? " [transporte de teste: " + r.messageId + "]" : ""}`);
    } catch (e) {
      ultimoEnvio = { quando: Date.now(), assunto, ok: false, para: emails.length, erro: `Falha no SMTP (${SMTP_HOST}:${SMTP_PORT}): ${e.code || e.message}` };
      log("falha ao enviar email:", e.code || e.message);
    } finally {
      enviando = false;
      avisar();
    }
  }

  return {
    estado,
    pronto,

    /** Cada leitura DADOS passa por aqui. */
    aoLer(leitura) {
      const f = leitura.faixa;
      const anterior = faixaAnterior;
      faixaAnterior = f;
      if (simulado && !dispararSimulados) {
        emAlerta = false;
        return;
      }
      const agora = Date.now();
      const entrou = f !== anterior && (f === 6 || (f === 5 && (anterior === null || anterior < 5)));
      if (entrou) {
        if (agora - (enviadoEm[f] ?? -Infinity) >= ESPERA_MS) {
          enviadoEm[f] = agora;
          emAlerta = true;
          enviar("alerta", leitura);
        } else emAlerta = true;
      } else if (emAlerta && f <= 2) {
        emAlerta = false;
        enviar("normal", leitura);
      }
    },

    /** Comandos do painel: adicionar, remover, simulados, teste. Devolve um erro em texto ou null. */
    async comando(msg, ultimaLeitura) {
      await pronto;
      if (msg.acao === "adicionar") {
        const email = String(msg.email ?? "").trim().toLowerCase();
        if (!EMAIL_OK.test(email)) return "Email inválido.";
        if (emails.includes(email)) return "Esse email já está na lista.";
        if (emails.length >= 50) return "A lista já tem 50 emails.";
        emails = [...emails, email];
        await salvar();
      } else if (msg.acao === "remover") {
        emails = emails.filter((e) => e !== String(msg.email ?? "").toLowerCase());
        await salvar();
      } else if (msg.acao === "simulados") {
        dispararSimulados = msg.valor === true;
        await writeFile(ARQ_CONFIG, JSON.stringify({ dispararSimulados }, null, 2) + "\n");
        if (!dispararSimulados) emAlerta = false;
      } else if (msg.acao === "teste") {
        if (enviando) return "Já tem um envio em andamento.";
        enviar("teste", ultimaLeitura);
      } else return "Comando desconhecido.";
      avisar();
      return null;
    },
  };
}
