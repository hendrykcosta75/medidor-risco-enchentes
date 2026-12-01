"""Alertas por email. Ficam no backend porque ele vê toda linha DADOS, mesmo
com o painel fechado. Regra:
  - email ao subir para a faixa 5 (perigo) e ao entrar na 6 (transbordo);
  - a mesma faixa só repete depois de 10 minutos;
  - email de "voltou ao normal" quando cai para a faixa 2 ou menos depois de
    um alerta;
  - com dados simulados (mock, ou um cenário tocado na maquete) só dispara se
    o interruptor estiver ligado.
A lista de destinatários fica em data/emails.json (fora do git) e é criada
vazia se não existir. Erro de SMTP vai para o painel e não derruba nada.

  SMTP_HOST (padrão 100.86.104.12), SMTP_PORT (25), EMAIL_REMETENTE
  (alerta@medidor.entelechy.com.br), PAINEL_URL (http://localhost:3000),
  ALERTA_ESPERA_MS (600000)
  EMAIL_TRANSPORTE=json  não envia nada: só registra (para testar)
"""

import asyncio
import html as html_mod
import json
import re
import smtplib
import time
from email.message import EmailMessage
from email.utils import formataddr, make_msgid

from .config import BACKEND, DADOS, env

ARQ_EMAILS = DADOS / "emails.json"
ARQ_CONFIG = DADOS / "alertas.json"
LOGO = BACKEND / "logo_email.png"

SMTP_HOST = env("SMTP_HOST", "100.86.104.12")
SMTP_PORT = int(env("SMTP_PORT", "25"))
REMETENTE = env("EMAIL_REMETENTE", "alerta@medidor.entelechy.com.br")
PAINEL_URL = env("PAINEL_URL", "http://localhost:3000")
FALSO = env("EMAIL_TRANSPORTE") == "json"
ESPERA_S = int(env("ALERTA_ESPERA_MS", str(10 * 60 * 1000))) / 1000

NOMES = {1: "normal", 2: "normal, subindo", 3: "atenção", 4: "alerta", 5: "perigo", 6: "transbordo"}
EMAIL_OK = re.compile(r'^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[a-z]{2,}$', re.I)

# cores das faixas (as mesmas de lib/faixas.ts): traço e texto sobre branco
CORES = {
    1: ("#10B981", "#047857"), 2: ("#84CC16", "#4D7C0F"), 3: ("#EAB308", "#A16207"),
    4: ("#F97316", "#C2410C"), 5: ("#EF4444", "#B91C1C"), 6: ("#DC2626", "#B91C1C"),
}
EQUIPE = ["Filipe Sena Oliveira", "Hendryk de Oliveira Costa", "Arthur Cauã Ribeiro Alves", "Artur Almeida",
          "Kalyl Vinicius de Lima Peixoto", "Cristian Rafael de Souza Freitas"]


def esc(s) -> str:
    return html_mod.escape(str(s), quote=True)


def _n(v: float, casas: int) -> str:
    return f"{v:.{casas}f}".replace(".", ",")


def _ler_json(arq, padrao):
    try:
        return json.loads(arq.read_text("utf-8"))
    except FileNotFoundError:
        DADOS.mkdir(parents=True, exist_ok=True)
        arq.write_text(json.dumps(padrao, indent=2) + "\n", "utf-8")
        return padrao


def montar_email(tipo: str, leitura: dict | None, quando: float | None = None, simulado: bool = False) -> dict:
    """Assunto, texto e HTML de um email. tipo: "alerta" | "normal" | "teste".
    O HTML segue o painel: céu azul, a logo do título (cid:logo), um cartão na
    cor da faixa com o índice grande, os números, a fileira dos 6 LEDs com o
    atual aceso, o que fazer e o botão do painel. Tabelas com estilo inline
    (Gmail, Outlook, celular), fontes do sistema e cores fixas."""
    quando = quando or time.time()
    lt = time.localtime(quando)
    f = leitura["faixa"] if leitura else None
    nome = NOMES[f][0].upper() + NOMES[f][1:] if f else ""
    if tipo == "teste":
        assunto, rotulo = "[Medidor de Enchente] Email de teste", "Email de teste"
        abertura = "Os alertas do painel estão chegando neste endereço."
        acao = "Nada a fazer: é só um teste. Quando o rio chegar à faixa 5 ou 6, vocês recebem um email como este."
    elif tipo == "normal":
        assunto, rotulo = f"[Medidor de Enchente] Voltou ao normal (faixa {f})", "Voltou ao normal"
        abertura = "O rio baixou e o risco voltou ao normal."
        acao = "Nada a fazer agora. O painel continua acompanhando e avisa se o risco subir de novo."
    else:
        assunto, rotulo = f"[Medidor de Enchente] Faixa {f} — {NOMES[f]}", "Alerta de enchente"
        abertura = "O rio passou do nível máximo do reservatório." if f == 6 else "O risco de enchente entrou na faixa de perigo."
        acao = (
            "Confiram a maquete agora e acompanhem o painel: o buzzer está tocando e o LED vermelho piscando."
            if f == 6
            else "Acompanhem o painel de perto: se o rio continuar subindo, a próxima faixa é o transbordo."
        )

    if leitura:
        c = leitura["chuvaPct"]
        intensidade = "sem chuva" if c == 0 else "fraca" if c < 35 else "moderada" if c < 70 else "forte"
        numeros = [
            ("Nível do rio", f"{_n(leitura['nivelCm'], 1)} cm", f"{leitura['nivelPct']}% da altura"),
            ("Chuva", f"{c}%", intensidade),
            ("Volume", f"{_n(leitura['volumeL'], 2)} L", "no reservatório"),
            ("Horário", time.strftime("%H:%M", lt), time.strftime("%d/%m/%Y", lt)),
        ]
    else:
        numeros = [("Horário", time.strftime("%d/%m/%Y %H:%M:%S", lt), "")]
    aviso = "Dados simulados (demonstração), não são do rio de verdade." if simulado else ""

    texto = [f"{rotulo.upper()}: {abertura}", ""]
    if leitura:
        texto.append(f"Faixa {f} · {nome} — índice {leitura['indice']}%")
    texto += [f"{k}: {v}{f' ({d})' if d else ''}" for k, v, d in numeros]
    texto += ["", acao]
    if aviso:
        texto.append(f"\n{aviso}")
    texto += ["", f"Abrir o painel: {PAINEL_URL}", "",
              "Medidor de Risco de Enchentes · Introdução à Engenharia da Computação · IC/UFAL",
              "Vocês recebem este email porque estão na lista de alertas do painel."]

    cor, cor_texto = CORES[f] if leitura else ("#0EA5E9", "#0369A1")
    cor_titulo = "#0f2540" if tipo == "teste" else cor_texto
    fonte = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

    leds = ""
    destaque = ""
    if leitura:
        tds = []
        for k in range(1, 7):
            aceso = k == f
            tds.append(
                f'<td align="center" style="padding:0 7px 0 0"><div style="width:22px;height:22px;border-radius:50%;'
                f'background:{CORES[k][0] if aceso else CORES[k][0] + "40"};border:2px solid {CORES[k][1] if aceso else CORES[k][0] + "55"}"></div>'
                f'<div style="margin-top:4px;font-size:11px;line-height:1;color:{CORES[k][1] if aceso else "#8a9ab3"};font-weight:{700 if aceso else 400}">{k}</div></td>'
            )
        leds = f'<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:18px"><tr>{"".join(tds)}</tr></table>'
        pontos_chuva = int(leitura["chuvaPct"] * 0.3 + 0.5)
        limitado = " (limitado a 100)" if leitura["nivelPct"] + pontos_chuva > 100 else ""
        destaque = f"""<tr><td style="padding:0 28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="{cor}1a" style="background:{cor}1a;border-radius:20px"><tr><td style="padding:20px 22px">
<p style="margin:0;font-size:14px;font-weight:700;color:{cor_texto}">Faixa {f} · {esc(nome)}</p>
<p style="margin:6px 0 0;font-size:60px;line-height:1;font-weight:600;letter-spacing:-1.5px;color:#0f2540">{leitura['indice']}<span style="font-size:24px;font-weight:400;color:#52678a">%</span></p>
<p style="margin:6px 0 0;font-size:13px;color:#52678a">índice de risco = nível {leitura['nivelPct']} + chuva {pontos_chuva}{limitado}</p>
{leds}
</td></tr></table></td></tr>"""

    celulas = "".join(
        f'<td width="25%" valign="top" style="padding:14px 6px 0 0"><p style="margin:0;font-size:12px;color:#52678a">{esc(k)}</p>'
        f'<p style="margin:3px 0 0;font-size:18px;font-weight:600;color:#0f2540;white-space:nowrap">{esc(v)}</p>'
        + (f'<p style="margin:2px 0 0;font-size:12px;color:#8a9ab3">{esc(d)}</p>' if d else "")
        + "</td>"
        for k, v, d in numeros
    )
    aviso_html = f'<br><span style="font-size:12.5px;color:#52678a">{esc(aviso)}</span>' if aviso else ""

    html = f"""<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>{esc(assunto)}</title>
<style>@media (max-width:620px){{.cartao{{border-radius:20px!important}}.pad{{padding-left:20px!important;padding-right:20px!important}}.num td{{display:inline-block!important;width:48%!important}}}}</style></head>
<body style="margin:0;padding:0;background:#dcefff;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden">{esc(rotulo)}: {esc(abertura)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#2f86e8" style="background:#2f86e8;background-image:linear-gradient(180deg,#1a63c4 0%,#2f86e8 22%,#5aa7f2 45%,#a9d2fb 78%,#dcefff 100%)">
<tr><td align="center" style="padding:32px 12px 40px;font-family:{fonte}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td align="center" style="padding:4px 8px 26px"><img src="cid:logo" width="520" alt="Medidor de Enchente" style="display:block;width:100%;max-width:520px;height:auto;border:0"></td></tr>
<tr><td class="cartao" bgcolor="#ffffff" style="background:#ffffff;border-radius:28px;color:#0f2540">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td class="pad" style="padding:28px 28px 18px">
<p style="margin:0;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#52678a">{esc(rotulo)}</p>
<p style="margin:8px 0 0;font-size:20px;line-height:1.35;font-weight:600;color:{cor_titulo}">{esc(abertura)}</p>
</td></tr>
{destaque}
<tr><td class="pad" style="padding:6px 28px 0"><table role="presentation" class="num" width="100%" cellpadding="0" cellspacing="0"><tr>{celulas}</tr></table></td></tr>
<tr><td class="pad" style="padding:20px 28px 0"><p style="margin:0;padding:14px 16px;border-radius:16px;background:#f2f6fb;font-size:14px;line-height:1.5;color:#34496a">{esc(acao)}{aviso_html}</p></td></tr>
<tr><td class="pad" style="padding:20px 28px 28px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#0f2540" style="border-radius:999px;background:#0f2540"><a href="{esc(PAINEL_URL)}" style="display:inline-block;padding:13px 22px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px">Abrir painel</a></td></tr></table>
</td></tr></table>
</td></tr>
<tr><td align="center" style="padding:20px 16px 0;font-size:12px;line-height:1.6;color:#34496a">
<strong style="color:#0f2540">Medidor de Risco de Enchentes</strong> · Introdução à Engenharia da Computação · IC/UFAL<br>
{" · ".join(EQUIPE)}<br>
<span style="color:#52678a">Vocês recebem este email porque estão na lista de alertas do painel. Para sair, peçam para tirar o endereço da lista.</span>
</td></tr>
</table></td></tr></table></body></html>"""
    return {"assunto": assunto, "text": "\n".join(texto), "html": html}


def _mensagem(email: dict, destinatarios: list[str]) -> EmailMessage:
    m = EmailMessage()
    m["Subject"] = email["assunto"]
    m["From"] = formataddr(("Medidor de Enchente", REMETENTE))
    m["To"] = ", ".join(destinatarios)
    m["Message-ID"] = make_msgid(domain=REMETENTE.split("@")[-1])
    m.set_content(email["text"])
    m.add_alternative(email["html"], subtype="html")
    # a logo vai junto, presa ao HTML (cid:logo), sem aparecer como anexo
    m.get_payload()[1].add_related(LOGO.read_bytes(), maintype="image", subtype="png", cid="<logo>", filename="logo.png",
                                   disposition="inline")
    return m


def _enviar_smtp(m: EmailMessage):
    with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as s:
        s.send_message(m)


class Alertas:
    """ao_mudar(estado) recebe o estado público (destinatários, interruptor,
    último envio) para o backend repassar ao painel."""

    def __init__(self, simulado: bool, ao_mudar, log):
        self.simulado = simulado
        self.ao_mudar = ao_mudar
        self.log = log
        self.emails: list[str] = []
        self.disparar_simulados = False
        self.ultimo_envio = None
        self.enviando = False
        self.faixa_anterior = None
        self.em_alerta = False
        self.enviado_em: dict[int, float] = {}
        try:
            lista = _ler_json(ARQ_EMAILS, [])
            self.emails = [e for e in lista if isinstance(e, str) and EMAIL_OK.match(e)] if isinstance(lista, list) else []
            cfg = _ler_json(ARQ_CONFIG, {"dispararSimulados": False})
            self.disparar_simulados = isinstance(cfg, dict) and cfg.get("dispararSimulados") is True
        except Exception as e:  # noqa: BLE001 - arquivo corrompido não pode derrubar o backend
            self.log(f"não consegui ler data/emails.json: {e}")

    def estado(self) -> dict:
        return {
            "tipo": "alertas",
            "destinatarios": self.emails,
            "dispararSimulados": self.disparar_simulados,
            "simulado": self.simulado,
            "transporte": "teste (nada é enviado)" if FALSO else f"{SMTP_HOST}:{SMTP_PORT}",
            "remetente": REMETENTE,
            "enviando": self.enviando,
            "ultimoEnvio": self.ultimo_envio,
        }

    def _avisar(self):
        self.ao_mudar(self.estado())

    def _salvar(self):
        ARQ_EMAILS.write_text(json.dumps(self.emails, indent=2) + "\n", "utf-8")

    async def enviar(self, tipo: str, leitura, simulado: bool | None = None):
        agora_ms = int(time.time() * 1000)
        if not self.emails:
            self.ultimo_envio = {"quando": agora_ms, "assunto": None, "ok": False, "para": 0, "erro": "Nenhum email na lista."}
            self._avisar()
            return
        email = montar_email(tipo, leitura, simulado=self.simulado if simulado is None else simulado)
        para = list(self.emails)
        self.enviando = True
        self._avisar()
        try:
            m = _mensagem(email, para)
            if FALSO:
                self.log(f"[transporte de teste] {email['assunto']} ({len(m.as_bytes())} bytes)")
            else:
                await asyncio.to_thread(_enviar_smtp, m)
            self.ultimo_envio = {"quando": int(time.time() * 1000), "assunto": email["assunto"], "ok": True, "para": len(para)}
            self.log(f"email enviado ({email['assunto']}) para {len(para)} destinatário(s)")
        except Exception as e:  # noqa: BLE001 - qualquer falha de rede vira aviso no painel
            motivo = type(e).__name__ if not str(e) else str(e)
            self.ultimo_envio = {"quando": int(time.time() * 1000), "assunto": email["assunto"], "ok": False, "para": len(para),
                                 "erro": f"Falha no SMTP ({SMTP_HOST}:{SMTP_PORT}): {motivo}"}
            self.log(f"falha ao enviar email: {motivo}")
        finally:
            self.enviando = False
            self._avisar()

    def ao_ler(self, leitura: dict, simulado: bool = False):
        """Cada leitura DADOS passa por aqui. simulado: a leitura vem de um
        cenário tocado na maquete (o Arduino é real, os valores não)."""
        f = leitura["faixa"]
        anterior, self.faixa_anterior = self.faixa_anterior, f
        simulado = self.simulado or simulado
        if simulado and not self.disparar_simulados:
            self.em_alerta = False
            return
        agora = time.time()
        entrou = f != anterior and (f == 6 or (f == 5 and (anterior is None or anterior < 5)))
        if entrou:
            self.em_alerta = True
            if agora - self.enviado_em.get(f, float("-inf")) >= ESPERA_S:
                self.enviado_em[f] = agora
                asyncio.create_task(self.enviar("alerta", leitura, simulado))
        elif self.em_alerta and f <= 2:
            self.em_alerta = False
            asyncio.create_task(self.enviar("normal", leitura, simulado))

    async def comando(self, msg: dict, ultima_leitura) -> str | None:
        """adicionar, remover, simulados, teste. Devolve um erro em texto ou None."""
        acao = msg.get("acao")
        if acao == "adicionar":
            email = str(msg.get("email") or "").strip().lower()
            if not EMAIL_OK.match(email):
                return "Email inválido."
            if email in self.emails:
                return "Esse email já está na lista."
            if len(self.emails) >= 50:
                return "A lista já tem 50 emails."
            self.emails = [*self.emails, email]
            self._salvar()
        elif acao == "remover":
            alvo = str(msg.get("email") or "").lower()
            self.emails = [e for e in self.emails if e != alvo]
            self._salvar()
        elif acao == "simulados":
            self.disparar_simulados = msg.get("valor") is True
            ARQ_CONFIG.write_text(json.dumps({"dispararSimulados": self.disparar_simulados}, indent=2) + "\n", "utf-8")
            if not self.disparar_simulados:
                self.em_alerta = False
        elif acao == "teste":
            if self.enviando:
                return "Já tem um envio em andamento."
            asyncio.create_task(self.enviar("teste", ultima_leitura))
        else:
            return "Comando desconhecido."
        self._avisar()
        return None
