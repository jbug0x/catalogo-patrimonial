"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { salas, setores } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth";
import { ehViolacaoUnica, esquemaNome, primeiroErro, type EstadoForm } from "@/lib/formularios";

const esquemaId = z.uuid();
const nomeSetor = esquemaNome("o nome do setor", 80);
const nomeSala = esquemaNome("o nome da sala", 80);

function concluir(sucesso: string): EstadoForm {
  revalidatePath("/admin/locais");
  return { sucesso };
}

export async function criarSetor(_: EstadoForm, dados: FormData): Promise<EstadoForm> {
  await exigirAdmin();
  const nome = nomeSetor.safeParse(dados.get("nome"));
  if (!nome.success) return { erro: primeiroErro(nome.error) };

  try {
    await db.insert(setores).values({ nome: nome.data });
  } catch (erro) {
    if (ehViolacaoUnica(erro)) return { erro: `Já existe um setor "${nome.data}".` };
    throw erro;
  }
  return concluir(`Setor "${nome.data}" criado.`);
}

export async function renomearSetor(id: string, _: EstadoForm, dados: FormData): Promise<EstadoForm> {
  await exigirAdmin();
  if (!esquemaId.safeParse(id).success) return { erro: "Setor não encontrado." };
  const nome = nomeSetor.safeParse(dados.get("nome"));
  if (!nome.success) return { erro: primeiroErro(nome.error) };

  try {
    await db.update(setores).set({ nome: nome.data }).where(eq(setores.id, id));
  } catch (erro) {
    if (ehViolacaoUnica(erro)) return { erro: `Já existe um setor "${nome.data}".` };
    throw erro;
  }
  return concluir("Setor renomeado.");
}

/** Desativar um setor também desativa as salas dele. Reativar não reativa as salas. */
export async function alternarSetor(id: string): Promise<EstadoForm> {
  await exigirAdmin();
  if (!esquemaId.safeParse(id).success) return { erro: "Setor não encontrado." };

  const ativo = await db.transaction(async (tx) => {
    const [setor] = await tx
      .update(setores)
      .set({ ativo: sql`not ${setores.ativo}` })
      .where(eq(setores.id, id))
      .returning({ ativo: setores.ativo });
    if (setor && !setor.ativo) {
      await tx.update(salas).set({ ativo: false }).where(eq(salas.setorId, id));
    }
    return setor?.ativo;
  });

  if (ativo === undefined) return { erro: "Setor não encontrado." };
  return concluir(ativo ? "Setor reativado." : "Setor e salas desativados.");
}

export async function criarSala(setorId: string, _: EstadoForm, dados: FormData): Promise<EstadoForm> {
  await exigirAdmin();
  if (!esquemaId.safeParse(setorId).success) return { erro: "Setor não encontrado." };
  const nome = nomeSala.safeParse(dados.get("nome"));
  if (!nome.success) return { erro: primeiroErro(nome.error) };

  const [setor] = await db
    .select({ ativo: setores.ativo })
    .from(setores)
    .where(eq(setores.id, setorId));
  if (!setor) return { erro: "Setor não encontrado." };
  if (!setor.ativo) return { erro: "Reative o setor antes de adicionar salas." };

  try {
    await db.insert(salas).values({ setorId, nome: nome.data });
  } catch (erro) {
    if (ehViolacaoUnica(erro)) return { erro: `Já existe a sala "${nome.data}" neste setor.` };
    throw erro;
  }
  return concluir(`Sala "${nome.data}" criada.`);
}

export async function renomearSala(id: string, _: EstadoForm, dados: FormData): Promise<EstadoForm> {
  await exigirAdmin();
  if (!esquemaId.safeParse(id).success) return { erro: "Sala não encontrada." };
  const nome = nomeSala.safeParse(dados.get("nome"));
  if (!nome.success) return { erro: primeiroErro(nome.error) };

  try {
    await db.update(salas).set({ nome: nome.data }).where(eq(salas.id, id));
  } catch (erro) {
    if (ehViolacaoUnica(erro)) return { erro: `Já existe a sala "${nome.data}" neste setor.` };
    throw erro;
  }
  return concluir("Sala renomeada.");
}

export async function alternarSala(id: string): Promise<EstadoForm> {
  await exigirAdmin();
  if (!esquemaId.safeParse(id).success) return { erro: "Sala não encontrada." };

  // Só reativa a sala se o setor dela estiver ativo.
  const [sala] = await db
    .update(salas)
    .set({ ativo: sql`not ${salas.ativo}` })
    .where(
      and(
        eq(salas.id, id),
        sql`(${salas.ativo} = true or exists (select 1 from ${setores} where ${setores.id} = ${salas.setorId} and ${setores.ativo}))`,
      ),
    )
    .returning({ ativo: salas.ativo });

  if (!sala) return { erro: "Reative o setor antes de reativar a sala." };
  return concluir(sala.ativo ? "Sala reativada." : "Sala desativada.");
}

