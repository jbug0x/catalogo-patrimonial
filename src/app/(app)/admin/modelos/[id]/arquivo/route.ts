import { z } from "zod";
import { db } from "@/db";
import { lerAparencia } from "@/lib/aparencia-bd";
import { obterUsuarioAtual } from "@/lib/auth";
import { gerarArquivo } from "@/lib/modelos";
import { lerConfiguracaoAtual, lerModelo } from "@/lib/modelos-bd";

/** Baixa um modelo guardado ou, com o id "atual", a configuração em uso. Só o Administrador. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return new Response("Não autenticado", { status: 401 });
  if (usuario.perfil !== "administrador") return new Response("Sem permissão", { status: 403 });

  const { id } = await params;
  let m: Awaited<ReturnType<typeof lerModelo>> = null;
  if (id === "atual") {
    const { instituicao, nomeSistema } = await lerAparencia();
    m = { id, nome: instituicao || nomeSistema, modelo: await lerConfiguracaoAtual(db) };
  } else if (z.uuid().safeParse(id).success) m = await lerModelo(db, id);
  if (!m) return new Response("Modelo não encontrado", { status: 404 });

  // Nome de arquivo só com letras simples: "Padrão 2026" vira "padrao-2026".
  const arquivo = m.nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return new Response(gerarArquivo(m.nome, m.modelo), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="modelo-${arquivo || "configuracao"}.json"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
