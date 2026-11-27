import "server-only";
import { tool } from "ai";
import { z } from "zod";
import { CENARIOS, rodarCenario } from "@/bridge/cenarios.mjs";
import { CONFIG, FAIXAS, nomeChuva, parcelaChuva } from "@/lib/faixas";
import { parseLinha, type Leitura } from "@/lib/protocolo";
import { lerBridge, pedirCenario, type Retrato } from "./bridge-servidor";
import { esquemaBloco, type SaidaBloco } from "./blocos";
import { TOPICOS, trechoDoProjeto } from "./projeto";

// Ferramentas do agente da aba IA. Todas leem do bridge (como o painel) ou do
// próprio repositório; a única que muda algo é tocar_cenario, e o bridge só
// aceita com o Arduino simulado (MOCK=1). Nenhuma abre a porta serial, grava o
// Uno, mexe em arquivos ou roda comandos.

const LIMITE_SEM_DADOS_S = 5;

function leituras(r: Retrato) {
  return r.linhas
    .map((l) => ({ l: parseLinha(l.texto), hora: l.hora }))
    .filter((x): x is { l: Leitura; hora: number } => x.l !== null);
}

function descrever(l: Leitura) {
  return {
    nivel_cm: l.nivelCm,
    nivel_pct: l.nivelPct,
    volume_l: l.volumeL,
    chuva_pct: l.chuvaPct,
    chuva: nomeChuva(l.chuvaPct),
    indice_pct: l.indice,
    conta: `${l.nivelPct} + ${l.chuvaPct} × 0,30 = ${l.nivelPct + parcelaChuva(l.chuvaPct)} (limitado a 100: ${l.indice})`,
    pontos_do_nivel: l.nivelPct,
    pontos_da_chuva: parcelaChuva(l.chuvaPct),
    pesa_mais: l.nivelPct >= parcelaChuva(l.chuvaPct) ? "nível" : "chuva",
    faixa: l.faixa,
    situacao: FAIXAS[l.faixa].nome,
    led: FAIXAS[l.faixa].led,
  };
}

function origem(r: Retrato) {
  if (!r.alcancavel) return "bridge desligado";
  if (r.conexao?.mock) return `bridge simulado (MOCK=${r.conexao.mock})`;
  if (r.conexao?.estado === "conectado") return `Arduino real em ${r.conexao.porta}`;
  if (r.conexao?.estado === "procurando") return "bridge ligado, sem Arduino";
  return `Arduino desconectado de ${r.conexao?.porta ?? "?"}`;
}

export const ferramentas = {
  ler_leitura_atual: tool({
    description:
      "Lê a leitura mais recente do medidor (nível do rio, chuva, índice de risco e faixa/LED), de onde ela vem e há quantos segundos chegou. Use para perguntas sobre o risco ou o estado agora.",
    inputSchema: z.object({}),
    execute: async () => {
      const r = await lerBridge();
      const ls = leituras(r);
      const ultima = ls.at(-1);
      if (!ultima) return { origem: origem(r), leitura: null, aviso: r.alcancavel ? "Nenhuma linha DADOS recebida ainda." : "O bridge não respondeu em " + r.url };
      const idade = Math.round((Date.now() - ultima.hora) / 1000);
      return {
        origem: origem(r),
        ha_segundos: idade,
        status: idade > LIMITE_SEM_DADOS_S ? "sem dados (leitura velha)" : "ao vivo",
        cenario: r.cenario?.estado === "tocando" || r.cenario?.estado === "fim" ? r.cenario.titulo : null,
        leitura: descrever(ultima.l),
      };
    },
  }),

  historico_recente: tool({
    description: "Leituras dos últimos segundos (até 60, uma por segundo), com resumo: mínimo e máximo do índice, faixas por onde passou e tendência do nível.",
    inputSchema: z.object({ segundos: z.number().int().min(5).max(60).default(30).describe("quantos segundos para trás") }),
    execute: async ({ segundos }) => {
      const r = await lerBridge();
      const agora = Date.now();
      const ls = leituras(r).filter((x) => agora - x.hora <= segundos * 1000 + 500);
      if (!ls.length) return { origem: origem(r), leituras: [], aviso: "Sem leituras nesse intervalo." };
      const idx = ls.map((x) => x.l.indice);
      const faixas: number[] = [];
      for (const x of ls) if (faixas.at(-1) !== x.l.faixa) faixas.push(x.l.faixa);
      const dn = ls.at(-1)!.l.nivelCm - ls[0].l.nivelCm;
      return {
        origem: origem(r),
        resumo: {
          leituras: ls.length,
          indice_min: Math.min(...idx),
          indice_max: Math.max(...idx),
          faixas_percorridas: faixas,
          nivel_variou_cm: Math.round(dn * 10) / 10,
          tendencia: Math.abs(dn) < 0.3 ? "estável" : dn > 0 ? "subindo" : "descendo",
        },
        // amostra compacta, da mais antiga para a mais nova
        leituras: ls.map((x) => ({ ha_s: Math.round((agora - x.hora) / 1000), nivel_cm: x.l.nivelCm, chuva_pct: x.l.chuvaPct, indice: x.l.indice, faixa: x.l.faixa })),
      };
    },
  }),

  verificar_saude: tool({
    description:
      "Confere a saúde do sistema: se o bridge responde, se o Arduino está conectado (ou simulado), se as linhas DADOS estão chegando, há quanto tempo, e se chegam linhas de outro sketch. Devolve problemas e o que fazer.",
    inputSchema: z.object({}),
    execute: async () => {
      const r = await lerBridge();
      const ls = leituras(r);
      const outras = r.linhas.filter((l) => !l.texto.startsWith("DADOS;") && !/^Medidor de enchentes pronto/.test(l.texto));
      const ultima = ls.at(-1);
      const idade = ultima ? Math.round((Date.now() - ultima.hora) / 1000) : null;
      const problemas: string[] = [];
      if (!r.alcancavel) problemas.push("O bridge não respondeu. Rodem npm run dev:all (ou dev:mock) na pasta dashboard.");
      else if (r.conexao?.estado === "procurando") problemas.push("O bridge não encontrou o Arduino. Confiram o cabo USB.");
      else if (r.conexao?.estado === "desconectado") problemas.push("O Arduino desconectou. Confiram o cabo e se nenhum outro programa (Monitor Serial) está com a porta.");
      if (r.alcancavel && !ultima && outras.length >= 3) problemas.push("Chegam linhas, mas nenhuma é DADOS: o Uno deve estar com o teste_hardware. Gravem o medidor_enchentes.");
      else if (r.alcancavel && r.conexao?.estado === "conectado" && !ultima)
        problemas.push("Conectado, mas sem DADOS ainda: o sketch só manda depois do primeiro eco do HC-SR04 (ponham um obstáculo a 10–30 cm).");
      if (idade !== null && idade > LIMITE_SEM_DADOS_S) problemas.push(`A última leitura tem ${idade} s; o painel mostra "sem dados".`);
      return {
        bridge: r.alcancavel ? "respondendo" : "sem resposta",
        url: r.url,
        origem: origem(r),
        arduino_simulado: !!r.conexao?.mock,
        linhas_dados_recentes: ls.length,
        ultima_leitura_ha_s: idade,
        outras_linhas: outras.slice(-3).map((l) => l.texto),
        cenario: r.cenario?.estado ?? null,
        tudo_ok: problemas.length === 0,
        problemas,
      };
    },
  }),

  listar_cenarios: tool({
    description: "Lista os cenários prontos da aba Simulação (id, o que fazem, duração e as faixas por onde passam).",
    inputSchema: z.object({}),
    execute: async () =>
      CENARIOS.map((c) => {
        const passos = rodarCenario(c);
        const faixas: number[] = [];
        for (const p of passos) if (p.leitura && faixas.at(-1) !== p.leitura.faixa) faixas.push(p.leitura.faixa);
        return { id: c.id, titulo: c.titulo, resumo: c.resumo, testa: c.testa, duracao_s: passos.length, faixas };
      }),
  }),

  tocar_cenario: tool({
    description:
      "Toca um cenário no bridge simulado (as linhas DADOS do cenário substituem o rio automático, uma por segundo, e o painel mostra). Use id 'automatico' para voltar ao rio automático. Só funciona com o Arduino simulado (MOCK=1); com o Arduino real fica bloqueado.",
    inputSchema: z.object({
      id: z.enum(["automatico", ...CENARIOS.map((c) => c.id)] as [string, ...string[]]).describe("id do cenário, ou 'automatico'"),
    }),
    execute: async ({ id }) => {
      const r = await pedirCenario(id === "automatico" ? null : id);
      if (!r.alcancavel) return { ok: false, motivo: "O bridge não respondeu." };
      if (!r.conexao?.mock || r.conexao.mock === "teste")
        return { ok: false, motivo: r.cenario?.motivo ?? "O bridge está ligado no Arduino de verdade; os cenários só tocam no bridge simulado (npm run dev:mock)." };
      if (r.cenario?.estado === "indisponivel") return { ok: false, motivo: r.cenario.motivo ?? "O bridge recusou o cenário." };
      const c = CENARIOS.find((x) => x.id === id);
      return {
        ok: true,
        estado: r.cenario?.estado ?? null,
        cenario: c ? { id: c.id, titulo: c.titulo, duracao_s: rodarCenario(c).length } : "rio automático",
        dica: "Acompanhem no Painel ou na aba Simulação.",
        fim: id === "automatico" ? null : "No fim, o último estado fica parado (o rio automático não volta sozinho); para voltar, toque o id 'automatico'.",
      };
    },
  }),

  explicar_projeto: tool({
    description:
      "Traz o texto do README e do sketch sobre um tópico do projeto, para explicar com as palavras da equipe: geral (o que é, equipe, estado), formula, faixas, pinagem, configuracao (variáveis do .ino), serial (formato DADOS), calibracao (sensor de chuva) ou painel (dashboard).",
    inputSchema: z.object({ topico: z.enum(TOPICOS) }),
    execute: async ({ topico }) => ({
      ...(await trechoDoProjeto(topico)),
      constantes: { peso_chuva: CONFIG.pesoChuva, chuva_minima_pct: CONFIG.chuvaMinimaPct, limiares: CONFIG.limiares, histerese: CONFIG.histerese, altura_maxima_cm: CONFIG.alturaMaximaCm },
    }),
  }),

  mostrar_bloco: tool({
    description:
      "Mostra um bloco de interface na conversa, desenhado pelo painel: metricas (até 6 números com rótulo), faixas (a régua das 6 faixas, com a atual destacada), grafico (índice, nível ou chuva dos últimos segundos, com dados reais), passos (lista numerada), aviso (caixa de info/ok/alerta/erro), tabela (pequena) ou acoes (botões com perguntas de continuação). Use quando um bloco explicar melhor que texto; não repita no texto o que o bloco já mostra.",
    inputSchema: z.object({ bloco: esquemaBloco }),
    execute: async ({ bloco }): Promise<SaidaBloco> => {
      if (bloco.tipo !== "grafico") return bloco;
      // o gráfico usa as leituras de verdade, nunca números do modelo
      const r = await lerBridge();
      const agora = Date.now();
      const campo = bloco.serie === "nivel" ? "nivelCm" : bloco.serie === "chuva" ? "chuvaPct" : "indice";
      const pontos = leituras(r)
        .filter((x) => agora - x.hora <= bloco.segundos * 1000 + 500)
        .map((x) => ({ haS: Math.round((agora - x.hora) / 1000), valor: x.l[campo], faixa: x.l.faixa }));
      return { ...bloco, pontos, unidade: bloco.serie === "nivel" ? "cm" : "%" };
    },
  }),
};

export type Ferramentas = typeof ferramentas;
