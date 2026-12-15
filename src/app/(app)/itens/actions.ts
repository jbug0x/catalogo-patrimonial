"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { fotosItem, historico, itens, salas, setores } from "@/db/schema";
import { exigirUsuario } from "@/lib/auth";
import { prepararUploadFoto, REGEX_CHAVE, removerArquivos } from "@/lib/armazenamento";
import { ehViolacaoUnica, primeiroErro } from "@/lib/formularios";
import { CAMPOS_HISTORICO, esquemaItem, MAX_FOTOS, rotuloEstado, type DadosItem } from "@/lib/itens";

export type ResultadoSalvar = { erro?: string; itemExistenteId?: string };

/** Gera os destinos de envio para `quantidade` fotos novas. */
export async function prepararFotos(quantidade: number) {
  await exigirUsuario();
  const n = Math.min(Math.max(Math.trunc(quantidade) || 0, 0), MAX_FOTOS);
  return Promise.all(Array.from({ length: n }, () => prepararUploadFoto()));
}

async function nomeDoLocal(salaId: string) {
  const [l] = await db
    .select({ sala: salas.nome, setor: setores.nome, ativo: sql<boolean>`${salas.ativo} and ${setores.ativo}` })
    .from(salas)
    .innerJoin(setores, eq(setores.id, salas.setorId))
    .where(eq(salas.id, salaId));
  return l ? { nome: `${l.setor} / ${l.sala}`, ativo: l.ativo } : null;
}

function fotosValidas(fotos: { chave: string; chaveMiniatura: string }[]) {
  return fotos.every(
    (f) =>
      REGEX_CHAVE.test(f.chave) &&
      !f.chave.endsWith("-mini.jpg") &&
      f.chaveMiniatura === f.chave.replace(/\.jpg$/, "-mini.jpg"),
  );
}

async function erroPatrimonioRepetido(numPatrimonio: string): Promise<ResultadoSalvar> {
  const [existente] = await db
    .select({ id: itens.id })
    .from(itens)
    .where(eq(itens.numPatrimonio, numPatrimonio));
  return {
    erro: `O patrimônio ${numPatrimonio} já está cadastrado.`,
    itemExistenteId: existente?.id,
  };
}

/** Cria (id = null) ou atualiza um item. Em caso de sucesso, redireciona para a página dele. */
export async function salvarItem(id: string | null, dados: DadosItem): Promise<ResultadoSalvar> {
  const usuario = await exigirUsuario();

  const r = esquemaItem.safeParse(dados);
  if (!r.success) return { erro: primeiroErro(r.error) };
  const item = r.data;
  if (!fotosValidas(item.fotos)) return { erro: "Foto inválida. Tente enviar de novo." };

  if (id === null) {
    const local = await nomeDoLocal(item.salaId);
    if (!local?.ativo) return { erro: "A sala escolhida não existe mais ou foi desativada." };

    let novoId: string;
    try {
      novoId = await db.transaction(async (tx) => {
        const [novo] = await tx
          .insert(itens)
          .values({
            numPatrimonio: item.numPatrimonio,
            numSerie: item.numSerie,
            descricao: item.descricao,
            categoria: item.categoria,
            estado: item.estado,
            observacao: item.observacao,
            salaId: item.salaId,
            criadoPor: usuario.id,
            atualizadoPor: usuario.id,
          })
          .returning({ id: itens.id });
        if (item.fotos.length) {
          await tx
            .insert(fotosItem)
            .values(item.fotos.map((f) => ({ ...f, itemId: novo.id, criadoPor: usuario.id })));
        }
        await tx.insert(historico).values({
          itemId: novo.id,
          usuarioId: usuario.id,
          acao: "criado",
          detalhes: { local: local.nome, fotos: item.fotos.length },
        });
        return novo.id;
      });
    } catch (erro) {
      if (ehViolacaoUnica(erro)) return erroPatrimonioRepetido(item.numPatrimonio);
      throw erro;
    }

    revalidatePath("/itens");
    redirect(`/itens/${novoId}?salvo=criado`);
  }

  // ---- Edição ----
  if (!z.uuid().safeParse(id).success) return { erro: "Item não encontrado." };
  const [atual] = await db.select().from(itens).where(eq(itens.id, id));
  if (!atual) return { erro: "Item não encontrado." };

  const mudouSala = atual.salaId !== item.salaId;
  const localNovo = mudouSala ? await nomeDoLocal(item.salaId) : null;
  if (mudouSala && !localNovo?.ativo) return { erro: "A sala escolhida não existe mais ou foi desativada." };

  const fotosAtuais = await db
    .select({ id: fotosItem.id, chave: fotosItem.chave, chaveMiniatura: fotosItem.chaveMiniatura })
    .from(fotosItem)
    .where(eq(fotosItem.itemId, id));
  const chavesMantidas = new Set(item.fotos.map((f) => f.chave));
  const chavesAtuais = new Set(fotosAtuais.map((f) => f.chave));
  const removidas = fotosAtuais.filter((f) => !chavesMantidas.has(f.chave));
  const adicionadas = item.fotos.filter((f) => !chavesAtuais.has(f.chave));

  const alteracoes: Record<string, { de: string | null; para: string | null }> = {};
  for (const [campo, rotulo] of Object.entries(CAMPOS_HISTORICO) as [keyof typeof CAMPOS_HISTORICO, string][]) {
    const de = atual[campo];
    const para = item[campo];
    if (de !== para) {
      alteracoes[rotulo] =
        campo === "estado"
          ? { de: rotuloEstado(atual.estado), para: rotuloEstado(item.estado) }
          : { de, para };
    }
  }

  const nada = !mudouSala && !removidas.length && !adicionadas.length && !Object.keys(alteracoes).length;
  if (nada) redirect(`/itens/${id}`);

  const localAntigo = mudouSala ? await nomeDoLocal(atual.salaId) : null;

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(itens)
        .set({
          numPatrimonio: item.numPatrimonio,
          numSerie: item.numSerie,
          descricao: item.descricao,
          categoria: item.categoria,
          estado: item.estado,
          observacao: item.observacao,
          salaId: item.salaId,
          atualizadoPor: usuario.id,
        })
        .where(eq(itens.id, id));

      if (removidas.length) {
        await tx.delete(fotosItem).where(
          and(eq(fotosItem.itemId, id), inArray(fotosItem.id, removidas.map((f) => f.id))),
        );
      }
      if (adicionadas.length) {
        await tx
          .insert(fotosItem)
          .values(adicionadas.map((f) => ({ ...f, itemId: id, criadoPor: usuario.id })));
      }

      const entradas: (typeof historico.$inferInsert)[] = [];
      const base = { itemId: id, usuarioId: usuario.id };
      if (Object.keys(alteracoes).length) entradas.push({ ...base, acao: "editado", detalhes: alteracoes });
      if (mudouSala) {
        entradas.push({ ...base, acao: "movido", detalhes: { de: localAntigo?.nome ?? "?", para: localNovo!.nome } });
      }
      if (adicionadas.length) {
        entradas.push({ ...base, acao: "foto_adicionada", detalhes: { quantidade: adicionadas.length } });
      }
      if (removidas.length) {
        entradas.push({ ...base, acao: "foto_removida", detalhes: { quantidade: removidas.length } });
      }
      await tx.insert(historico).values(entradas);
    });
  } catch (erro) {
    if (ehViolacaoUnica(erro)) return erroPatrimonioRepetido(item.numPatrimonio);
    throw erro;
  }

  await removerArquivos(removidas.flatMap((f) => [f.chave, f.chaveMiniatura]));
  revalidatePath("/itens");
  redirect(`/itens/${id}?salvo=editado`);
}
