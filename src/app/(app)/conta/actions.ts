"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { usuarios } from "@/db/schema";
import { criarSessao, encerrarSessoesDoUsuario, exigirUsuario } from "@/lib/auth";
import { esquemaSenha, primeiroErro, type EstadoForm } from "@/lib/formularios";

export async function trocarSenha(_: EstadoForm, dados: FormData): Promise<EstadoForm> {
  const usuario = await exigirUsuario();

  const atual = String(dados.get("senhaAtual") ?? "");
  const nova = esquemaSenha.safeParse(dados.get("novaSenha"));
  if (!nova.success) return { erro: primeiroErro(nova.error) };
  if (nova.data !== dados.get("confirmacao")) return { erro: "A confirmação não bate com a nova senha." };

  const [registro] = await db
    .select({ senhaHash: usuarios.senhaHash })
    .from(usuarios)
    .where(eq(usuarios.id, usuario.id));
  if (!registro || !(await bcrypt.compare(atual, registro.senhaHash))) {
    return { erro: "Senha atual incorreta." };
  }

  await db
    .update(usuarios)
    .set({ senhaHash: await bcrypt.hash(nova.data, 12) })
    .where(eq(usuarios.id, usuario.id));

  // Derruba as sessões em outros aparelhos e mantém esta aberta.
  await encerrarSessoesDoUsuario(usuario.id);
  await criarSessao(usuario.id);

  return { sucesso: "Senha alterada." };
}
