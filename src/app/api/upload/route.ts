import { obterUsuarioAtual } from "@/lib/auth";
import { gravarLocal, TAMANHO_MAXIMO_FOTO, uploadLocalValido } from "@/lib/armazenamento";

// Recebe fotos quando ARMAZENAMENTO=local. Com R2, o celular envia direto para lá.
export async function PUT(request: Request) {
  if (!(await obterUsuarioAtual())) return new Response("Não autenticado", { status: 401 });

  const q = new URL(request.url).searchParams;
  const chave = q.get("chave") ?? "";
  if (!uploadLocalValido(chave, Number(q.get("expira")), q.get("assinatura") ?? "")) {
    return new Response("Link de envio inválido ou expirado", { status: 403 });
  }

  const tamanhoDeclarado = Number(request.headers.get("content-length") ?? 0);
  if (tamanhoDeclarado > TAMANHO_MAXIMO_FOTO) return new Response("Arquivo grande demais", { status: 413 });

  const dados = Buffer.from(await request.arrayBuffer());
  if (dados.length === 0 || dados.length > TAMANHO_MAXIMO_FOTO) {
    return new Response("Tamanho inválido", { status: 413 });
  }
  // O app só envia JPEG (o navegador converte antes): confere a assinatura do formato.
  if (dados[0] !== 0xff || dados[1] !== 0xd8 || dados[2] !== 0xff) {
    return new Response("Formato inválido", { status: 415 });
  }

  await gravarLocal(chave, dados);
  return new Response(null, { status: 204 });
}
