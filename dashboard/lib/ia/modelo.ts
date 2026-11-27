import "server-only";
import { createDeepSeek } from "@ai-sdk/deepseek";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { LanguageModel } from "ai";
import { modeloFalso } from "./falso";

// Provedor e modelo vêm do .env.local (nunca do navegador):
//   PROVEDOR_IA=openrouter | deepseek
//   MODELO_IA=...            (opcional; padrão abaixo)
//   OPENROUTER_API_KEY / DEEPSEEK_API_KEY
// As chaves só são lidas aqui, no servidor, e nunca vão para logs nem respostas.

export type Provedor = "openrouter" | "deepseek";

const PADRAO: Record<Provedor, { modelo: string; variavel: string }> = {
  openrouter: { modelo: "deepseek/deepseek-v4-flash", variavel: "OPENROUTER_API_KEY" },
  deepseek: { modelo: "deepseek-v4-flash", variavel: "DEEPSEEK_API_KEY" },
};

export interface ConfigIA {
  provedor: Provedor;
  modelo: string;
  /** nome da variável da chave (o valor nunca sai do servidor) */
  variavel: string;
  configurado: boolean;
}

export function configIA(): ConfigIA {
  const p = (process.env.PROVEDOR_IA ?? "openrouter").trim().toLowerCase();
  const provedor: Provedor = p === "deepseek" ? "deepseek" : "openrouter";
  const { modelo, variavel } = PADRAO[provedor];
  return {
    provedor,
    modelo: process.env.MODELO_IA?.trim() || modelo,
    variavel,
    configurado: !!process.env[variavel]?.trim(),
  };
}

/** O modelo de verdade, ou o falso (respostas prontas, para testar a aba sem chave). */
export function criarModelo(falso: boolean): LanguageModel {
  if (falso) return modeloFalso();
  const c = configIA();
  const apiKey = process.env[c.variavel]?.trim();
  if (c.provedor === "deepseek") return createDeepSeek({ apiKey })(c.modelo);
  return createOpenRouter({ apiKey, headers: { "X-Title": "Medidor de Enchente" } }).chat(c.modelo);
}
