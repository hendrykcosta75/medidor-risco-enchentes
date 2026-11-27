import { configIA } from "@/lib/ia/modelo";

// Diz à aba IA se há chave configurada, sem nunca devolver a chave.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  const { provedor, modelo, variavel, configurado } = configIA();
  return Response.json({ provedor, modelo, variavel, configurado });
}
