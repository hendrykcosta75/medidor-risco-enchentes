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
const LOGO = fileURLToPath(new URL("./email/logo.png", import.meta.url));

/**
 * Assunto, texto, HTML e anexos de um email. tipo: "alerta" | "normal" | "teste".
 * O HTML segue o painel: céu azul, a logo do título enchendo de água e um
 * cartão branco com o índice grande na cor da faixa. Tabelas e estilos inline,
 * para funcionar no Gmail e no Outlook; a logo vai anexada (cid:logo).
 */
export function montarEmail(tipo, leitura, quando = Date.now(), simulado = false) {
  const f = leitura?.faixa;
  const assunto =
    tipo === "teste"
      ? "[Medidor de Enchente] Email de teste"
      : tipo === "normal"
        ? `[Medidor de Enchente] Voltou ao normal (faixa ${f})`
        : `[Medidor de Enchente] Faixa ${f} — ${NOMES[f]}`;
  const abertura =
    tipo === "teste"
      ? "Este é um email de teste do painel do medidor de enchente. Se chegou, os alertas vão chegar também."
      : tipo === "normal"
        ? `O rio voltou ao normal: faixa ${f} (${NOMES[f]}).`
        : f === 6
          ? "Transbordo: o rio passou do nível máximo do reservatório."
          : "Perigo: o risco de enchente entrou na faixa 5.";
  const linhas = leitura
    ? [
        ["Nível do rio", `${leitura.nivelCm.toFixed(1).replace(".", ",")} cm (${leitura.nivelPct}%)`],
        ["Chuva", `${leitura.chuvaPct}%`],
        ["Horário", hora(quando)],
      ]
    : [["Horário", hora(quando)]];
  const aviso = simulado ? "Dados simulados (demonstração), não são do rio de verdade." : "";
  const text = [
    abertura,
    "",
    leitura ? `Faixa: ${f} — ${NOMES[f]}` : null,
    leitura ? `Índice de risco: ${leitura.indice}%` : null,
    ...linhas.map(([k, v]) => `${k}: ${v}`),
    aviso ? `\n${aviso}` : null,
    "",
    `Painel: ${PAINEL_URL}`,
    "",
    "Medidor de Risco de Enchentes · IC/UFAL",
  ]
    .filter((x) => x !== null)
    .join("\n");

  const corTexto = leitura ? CORES[f][1] : "#0369A1";
  const fonte = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  // régua das 6 faixas, com a atual cheia e as outras claras
  const regua = leitura
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 6px"><tr>${[1, 2, 3, 4, 5, 6]
        .map((k) => `<td style="padding:0 2px"><div style="height:8px;border-radius:99px;background:${CORES[k][0]};opacity:${k === f ? 1 : 0.25}"></div></td>`)
        .join("")}</tr></table>`
    : "";
  const destaque = leitura
    ? `<p style="margin:14px 0 0;font-size:56px;line-height:1;font-weight:600;letter-spacing:-1px;color:#0f2540">${leitura.indice}<span style="font-size:22px;font-weight:400;color:#52678a">%</span></p>
<p style="margin:8px 0 0;font-size:15px;font-weight:600;color:${corTexto}">Faixa ${f} · ${escapar(NOMES[f][0].toUpperCase() + NOMES[f].slice(1))}</p>${regua}`
    : "";
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapar(assunto)}</title></head>
<body style="margin:0;padding:0;background:#dcefff">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#2f86e8" style="background:#2f86e8;background-image:linear-gradient(180deg,#1a63c4 0%,#2f86e8 22%,#5aa7f2 45%,#a9d2fb 78%,#dcefff 100%)">
<tr><td align="center" style="padding:32px 16px 40px;font-family:${fonte}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td align="center" style="padding:4px 0 26px"><img src="cid:logo" width="520" alt="Medidor de Enchente" style="display:block;width:100%;max-width:520px;height:auto;border:0"></td></tr>
<tr><td style="background:#ffffff;border-radius:24px;padding:28px 28px 24px;color:#0f2540">
<p style="margin:0;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#52678a">${tipo === "teste" ? "Email de teste" : tipo === "normal" ? "Voltou ao normal" : "Alerta de enchente"}</p>
<p style="margin:8px 0 0;font-size:17px;line-height:1.45;font-weight:600;color:${tipo === "teste" ? "#0f2540" : corTexto}">${escapar(abertura)}</p>
${destaque}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px;font-size:14px">${linhas
    .map(([k, v]) => `<tr><td style="padding:9px 0;border-top:1px solid #e8edf4;color:#52678a">${escapar(k)}</td><td align="right" style="padding:9px 0;border-top:1px solid #e8edf4;font-weight:600;color:#0f2540">${escapar(v)}</td></tr>`)
    .join("")}</table>
${aviso ? `<p style="margin:14px 0 0;padding:10px 14px;border-radius:14px;background:#f2f6fb;font-size:13px;color:#52678a">${escapar(aviso)}</p>` : ""}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:22px"><tr><td style="border-radius:999px;background:#0f2540"><a href="${escapar(PAINEL_URL)}" style="display:inline-block;padding:12px 20px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none">Abrir o painel</a></td></tr></table>
</td></tr>
<tr><td align="center" style="padding:18px 8px 0;font-size:12px;color:#34496a">Medidor de Risco de Enchentes · IC/UFAL<br>Vocês recebem este email porque estão na lista de alertas do painel.</td></tr>
</table></td></tr></table></body></html>`;
  return { assunto, text, html, attachments: [{ filename: "logo.png", path: LOGO, cid: "logo" }] };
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
