import { obterUsuarioAtual } from "@/lib/auth";
import { lerLocal, REGEX_CHAVE, urlLeituraR2 } from "@/lib/armazenamento";

// Entrega as fotos só para quem está logado.
export async function GET(_: Request, { params }: RouteContext<"/fotos/[arquivo]">) {
  if (!(await obterUsuarioAtual())) return new Response("Não autenticado", { status: 401 });

  const { arquivo } = await params;
  const chave = `fotos/${arquivo}`;
  if (!REGEX_CHAVE.test(chave)) return new Response("Não encontrado", { status: 404 });

  const urlR2 = await urlLeituraR2(chave);
  if (urlR2) {
    return new Response(null, {
      status: 302,
      headers: { Location: urlR2, "Cache-Control": "private, max-age=1800" },
    });
  }

  try {
    const dados = await lerLocal(chave);
    return new Response(new Uint8Array(dados), {
      headers: {
        "Content-Type": "image/jpeg",
        // A chave nunca é reaproveitada, então a foto pode ficar em cache.
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("Não encontrado", { status: 404 });
  }
}
