import { z } from "zod";
import { db } from "@/db";
import { obterUsuarioAtual } from "@/lib/auth";
import { buscarNumero } from "@/lib/busca-numero";
import { podeEditar } from "@/lib/perfis";

const esquema = z.object({ q: z.string().max(40), ignorar: z.array(z.uuid()).max(5) });

/** Usada pelo cadastro enquanto se digita um número de patrimônio. */
export async function GET(request: Request) {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return new Response("Não autenticado", { status: 401 });
  if (!podeEditar(usuario.perfil)) return new Response("Sem permissão", { status: 403 });

  const sp = new URL(request.url).searchParams;
  const r = esquema.safeParse({ q: sp.get("q") ?? "", ignorar: sp.getAll("ignorar") });
  if (!r.success) return new Response("Pedido inválido", { status: 400 });
  return Response.json(await buscarNumero(db, r.data.q, r.data.ignorar), { headers: { "Cache-Control": "no-store" } });
}
