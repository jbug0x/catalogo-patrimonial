import { obterUsuarioAtual } from "@/lib/auth";
import { itensParaRelatorio, MAX_ITENS_RELATORIO, nomeDoFiltroDeLocal } from "@/lib/consultas-itens";
import { lerFiltros } from "@/lib/filtros-itens";
import { rotuloEstado } from "@/lib/itens";
import { gerarRelatorioExcel, type ModoFotos } from "@/lib/relatorio-excel";

// Miniaturas de muitos itens podem levar alguns segundos.
export const maxDuration = 120;

/** Endereço do app visto pelo navegador, para os links dentro da planilha. */
function urlBase(request: Request) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  const protocolo = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${protocolo}://${host}`;
}

// GET /relatorios/itens?q=&local=&estado=&fotos=link|miniatura
export async function GET(request: Request) {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return new Response("Não autenticado", { status: 401 });
  if (usuario.perfil !== "admin") return new Response("Só o admin pode exportar relatórios.", { status: 403 });

  const sp = new URL(request.url).searchParams;
  const { filtros, parametros } = lerFiltros(sp);
  const modoFotos: ModoFotos = sp.get("fotos") === "miniatura" ? "miniatura" : "link";

  const [linhas, nomeLocal] = await Promise.all([itensParaRelatorio(filtros), nomeDoFiltroDeLocal(filtros)]);
  if (linhas.length > MAX_ITENS_RELATORIO) {
    return new Response(
      `O relatório passou de ${MAX_ITENS_RELATORIO} itens. Use os filtros para dividir em partes.`,
      { status: 413, headers: { "Content-Type": "text/plain; charset=utf-8" } },
    );
  }

  const filtrosDescritos = [
    parametros.q && `Busca: "${parametros.q}"`,
    nomeLocal && `Local: ${nomeLocal}`,
    parametros.estado && `Estado: ${rotuloEstado(parametros.estado)}`,
  ].filter(Boolean) as string[];

  const arquivo = await gerarRelatorioExcel({
    linhas,
    modoFotos,
    urlBase: urlBase(request),
    geradoPor: usuario.nome,
    filtrosDescritos,
  });

  const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }); // AAAA-MM-DD
  return new Response(new Uint8Array(arquivo), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="patrimonio-${hoje}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
