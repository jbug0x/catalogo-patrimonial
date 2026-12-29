import { lerAparencia } from "@/lib/aparencia-bd";
import { obterUsuarioAtual } from "@/lib/auth";
import { gerarExcelResumo } from "@/lib/resumo-excel";
import { carregarResumo } from "../dados";

// Todos os perfis podem exportar; quem não está logado, não.
export async function GET(request: Request) {
  if (!(await obterUsuarioAtual())) return new Response("Não autenticado", { status: 401 });

  const { linhas, resumo, filtrosTexto } = await carregarResumo(Object.fromEntries(new URL(request.url).searchParams));
  const arquivo = await gerarExcelResumo(resumo, linhas, filtrosTexto, await lerAparencia());
  // "sv-SE" escreve a data como 2026-12-31.
  const dia = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  return new Response(arquivo as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="resumo-patrimonio-${dia}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
