"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import type { BdOuTransacao } from "@/db/conexao";
import { formatosNumero, origens } from "@/db/schema";
import { registrarAuditoria } from "@/lib/auditoria";
import { exigirAdmin, ipDaRequisicao } from "@/lib/auth";
import { ehViolacaoUnica, primeiroErro, type EstadoForm } from "@/lib/formularios";
import { descreverFormato, esquemaFormato, type FormatoNumero } from "@/lib/regras";

/** Retrato legível do formato, para a auditoria. */
async function retrato(bd: BdOuTransacao, f: Omit<FormatoNumero, "id">) {
  const [o] = f.origemId ? await bd.select({ nome: origens.nome }).from(origens).where(eq(origens.id, f.origemId)) : [];
  return { Nome: f.nome, Formato: descreverFormato(f), Origem: o?.nome ?? "Qualquer" };
}

/** Cria (id = null) ou altera um formato. As pendências são recalculadas a cada tela. */
export async function salvarFormato(id: string | null, _: EstadoForm, dados: FormData): Promise<EstadoForm> {
  const admin = await exigirAdmin();
  const txt = (k: string) => String(dados.get(k) ?? "");
  const r = esquemaFormato.safeParse({
    nome: txt("nome"),
    prefixo: txt("prefixo"),
    tamanhoMin: txt("tamanhoMin"),
    tamanhoMax: txt("tamanhoMax") || txt("tamanhoMin"),
    aceitaLetras: txt("aceitaLetras") === "sim",
    sufixo: txt("sufixo"),
    origemId: txt("origemId"),
  });
  if (!r.success) return { erro: primeiroErro(r.error) };
  if (id !== null && !z.uuid().safeParse(id).success) return { erro: "Formato não encontrado." };
  if (r.data.origemId) {
    const [o] = await db.select({ id: origens.id }).from(origens).where(eq(origens.id, r.data.origemId));
    if (!o) return { erro: "A origem escolhida não existe." };
  }
  const ip = await ipDaRequisicao();

  try {
    const achou = await db.transaction(async (tx) => {
      const [antes] = id ? await tx.select().from(formatosNumero).where(eq(formatosNumero.id, id)).for("update") : [];
      if (id && !antes) return false;
      const [salvo] = id
        ? await tx.update(formatosNumero).set(r.data).where(eq(formatosNumero.id, id)).returning({ id: formatosNumero.id })
        : await tx.insert(formatosNumero).values(r.data).returning({ id: formatosNumero.id });
      await registrarAuditoria(tx, {
        usuarioId: admin.id,
        entidade: "formato",
        entidadeId: salvo.id,
        acao: id ? "editar" : "criar",
        antes: antes && (await retrato(tx, antes)),
        depois: await retrato(tx, r.data),
        ip,
      });
      return true;
    });
    if (!achou) return { erro: "Formato não encontrado." };
  } catch (erro) {
    if (ehViolacaoUnica(erro)) return { erro: `Já existe um formato "${r.data.nome}".` };
    throw erro;
  }
  revalidatePath("/", "layout");
  return { sucesso: id ? "Formato alterado." : `"${r.data.nome}" criado.` };
}

/** Remove só a regra: nenhum bem nem número é alterado. */
export async function removerFormato(id: string): Promise<EstadoForm> {
  const admin = await exigirAdmin();
  if (!z.uuid().safeParse(id).success) return { erro: "Formato não encontrado." };
  const ip = await ipDaRequisicao();
  const achou = await db.transaction(async (tx) => {
    const [f] = await tx.delete(formatosNumero).where(eq(formatosNumero.id, id)).returning();
    if (!f) return false;
    await registrarAuditoria(tx, { usuarioId: admin.id, entidade: "formato", entidadeId: id, acao: "excluir", antes: await retrato(tx, f), ip });
    return true;
  });
  if (!achou) return { erro: "Formato não encontrado." };
  revalidatePath("/", "layout");
  return { sucesso: "Formato removido." };
}
