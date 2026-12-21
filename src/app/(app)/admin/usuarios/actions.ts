"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { perfilEnum, usuarios } from "@/db/schema";
import { encerrarSessoesDoUsuario, exigirAdmin } from "@/lib/auth";
import {
  ehViolacaoUnica,
  esquemaLogin,
  esquemaNome,
  esquemaSenha,
  primeiroErro,
  type EstadoForm,
} from "@/lib/formularios";

const esquemaNovo = z.object({
  nome: esquemaNome("o nome"),
  login: esquemaLogin,
  senha: esquemaSenha,
  perfil: z.enum(perfilEnum.enumValues),
});

export async function criarUsuario(_: EstadoForm, dados: FormData): Promise<EstadoForm> {
  await exigirAdmin();

  const r = esquemaNovo.safeParse(Object.fromEntries(dados));
  if (!r.success) return { erro: primeiroErro(r.error) };

  try {
    await db.insert(usuarios).values({
      nome: r.data.nome,
      login: r.data.login,
      perfil: r.data.perfil,
      senhaHash: await bcrypt.hash(r.data.senha, 12),
    });
  } catch (erro) {
    if (ehViolacaoUnica(erro)) return { erro: `O login "${r.data.login}" já está em uso.` };
    throw erro;
  }

  revalidatePath("/admin/usuarios");
  return { sucesso: `Usuário "${r.data.login}" criado.` };
}

const esquemaEdicao = z.object({
  nome: esquemaNome("o nome"),
  perfil: z.enum(perfilEnum.enumValues),
  ativo: z.literal("on").optional(),
  novaSenha: z.union([z.literal(""), esquemaSenha]).optional(),
});

export async function editarUsuario(
  id: string,
  _: EstadoForm,
  dados: FormData,
): Promise<EstadoForm> {
  const admin = await exigirAdmin();
  if (!z.uuid().safeParse(id).success) return { erro: "Usuário não encontrado." };

  const r = esquemaEdicao.safeParse(Object.fromEntries(dados));
  if (!r.success) return { erro: primeiroErro(r.error) };

  const ativo = r.data.ativo === "on";
  const ehVoceMesmo = id === admin.id;
  if (ehVoceMesmo && (!ativo || r.data.perfil !== "administrador")) {
    return { erro: "Você não pode desativar nem tirar o perfil de administrador da sua própria conta." };
  }

  const novaSenha = r.data.novaSenha || null;
  const atualizado = await db
    .update(usuarios)
    .set({
      nome: r.data.nome,
      perfil: r.data.perfil,
      ativo,
      ...(novaSenha ? { senhaHash: await bcrypt.hash(novaSenha, 12) } : {}),
    })
    .where(eq(usuarios.id, id))
    .returning({ id: usuarios.id });
  if (atualizado.length === 0) return { erro: "Usuário não encontrado." };

  // Desativado ou com senha redefinida: sai de todos os aparelhos.
  if (!ehVoceMesmo && (!ativo || novaSenha)) await encerrarSessoesDoUsuario(id);

  revalidatePath("/admin/usuarios");
  return { sucesso: novaSenha ? "Dados e senha atualizados." : "Dados atualizados." };
}
