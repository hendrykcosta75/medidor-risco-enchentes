import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

// Trechos do README do repositório e do bloco CONFIGURACAO do sketch, para o
// agente explicar o projeto com o texto que a equipe escreveu. Só lê estes
// três arquivos fixos; nada vem do pedido do usuário.

const RAIZ = path.resolve(process.cwd(), "..");
const ARQUIVOS = {
  readme: path.join(RAIZ, "README.md"),
  sketch: path.join(RAIZ, "medidor_enchentes", "medidor_enchentes.ino"),
  painel: path.join(process.cwd(), "README.md"),
};

export const TOPICOS = ["geral", "formula", "faixas", "pinagem", "configuracao", "serial", "calibracao", "painel"] as const;
export type Topico = (typeof TOPICOS)[number];

const ler = async (f: string) => {
  try {
    return await readFile(f, "utf8");
  } catch {
    return "";
  }
};

/** Seção de markdown que começa no título (## ou ###) e vai até o próximo título do mesmo nível. */
function secao(md: string, titulo: string): string {
  const linhas = md.split("\n");
  const i = linhas.findIndex((l) => /^#{2,3} /.test(l) && l.replace(/^#+ /, "").trim().toLowerCase() === titulo.toLowerCase());
  if (i < 0) return "";
  const nivel = linhas[i].match(/^#+/)![0].length;
  let j = i + 1;
  while (j < linhas.length && !(new RegExp(`^#{1,${nivel}} `).test(linhas[j]))) j++;
  return linhas.slice(i, j).join("\n").trim();
}

/** Bloco CONFIGURACAO do sketch (do primeiro "CONFIGURACAO" até "Fim da configuracao"). */
function blocoConfiguracao(ino: string): string {
  const a = ino.indexOf("CONFIGURACAO");
  const b = ino.indexOf("Fim da configuracao");
  return a >= 0 && b > a ? ino.slice(ino.lastIndexOf("\n", a), b).trim() : "";
}

const LIMITE = 7000;

export async function trechoDoProjeto(topico: Topico) {
  const [readme, ino, painel] = await Promise.all([ler(ARQUIVOS.readme), ler(ARQUIVOS.sketch), ler(ARQUIVOS.painel)]);
  // a abertura do README tem a logo e os badges em HTML: só o texto interessa
  const intro = readme.split(/\n## /)[0].replace(/<[^>]+>/g, "").replace(/\n{3,}/g, "\n\n").trim();
  let partes: string[];
  switch (topico) {
    case "formula":
    case "faixas":
      partes = [secao(readme, "O que é")];
      break;
    case "pinagem":
      partes = [secao(readme, "Ligações")];
      break;
    case "configuracao":
      partes = [secao(readme, "Configuração"), "Bloco CONFIGURACAO do medidor_enchentes.ino:\n" + blocoConfiguracao(ino)];
      break;
    case "calibracao":
      partes = [secao(readme, "Calibrando o sensor de chuva")];
      break;
    case "serial":
      partes = [secao(readme, "Saída serial")];
      break;
    case "painel":
      partes = [painel.split(/\n## /)[0].trim(), secao(painel, "Aba Simulação"), secao(painel, "Aba Esquema")];
      break;
    default:
      partes = [intro, secao(readme, "Equipe"), secao(readme, "Estado do projeto")];
  }
  const texto = partes.filter(Boolean).join("\n\n").slice(0, LIMITE);
  return { topico, fonte: topico === "configuracao" ? "README.md e medidor_enchentes.ino" : topico === "painel" ? "dashboard/README.md" : "README.md", texto };
}
