"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { categorias, locais, setores, tipoCategoriaEnum } from "@/db/schema";
import { registrarAuditoria } from "@/lib/auditoria";
import { exigirAdmin, ipDaRequisicao } from "@/lib/auth";
import { ehViolacaoUnica, esquemaNome, primeiroErro, type EstadoForm } from "@/lib/formularios";
import { tipoCategoriaPeloNome } from "@/lib/patrimonio";
import { ehTipoCadastro, TIPOS_CADASTRO, type TipoCadastro } from "./tipos";

const TABELAS = { setores, locais, categorias };
const esquemaId = z.uuid();

function preparar(tipo: TipoCadastro, dados?: FormData) {
  const nome = esquemaNome(`o nome do ${TIPOS_CADASTRO[tipo].singular}`, 80).safeParse(dados?.get("nome"));
  return nome;
}

function concluir(tipo: TipoCadastro, sucesso: string): EstadoForm {
  revalidatePath("/admin/cadastros");
  revalidatePath("/bens");
  return { sucesso };
}

const repetido = (tipo: TipoCadastro, nome: string) => ({ erro: `Já existe ${TIPOS_CADASTRO[tipo].singular === "categoria" ? "uma categoria" : `um ${TIPOS_CADASTRO[tipo].singular}`} "${nome}".` });

export async function criarCadastro(tipo: TipoCadastro, _: EstadoForm, dados: FormData): Promise<EstadoForm> {
  const admin = await exigirAdmin();
  if (!ehTipoCadastro(tipo)) return { erro: "Cadastro inválido." };
  const nome = preparar(tipo, dados);
  if (!nome.success) return { erro: primeiroErro(nome.error) };
  const tabela = TABELAS[tipo];
  try {
    const [novo] =
      tipo === "categorias"
        ? await db
            .insert(categorias)
            .values({ nome: nome.data, tipo: tipoCategoriaPeloNome(nome.data) })
            .returning({ id: categorias.id })
        : await db.insert(tabela).values({ nome: nome.data }).returning({ id: tabela.id });
    await registrarAuditoria(db, {
      usuarioId: admin.id,
      entidade: TIPOS_CADASTRO[tipo].singular,
      entidadeId: novo.id,
      acao: "criar",
      depois: { Nome: nome.data },
      ip: await ipDaRequisicao(),
    });
  } catch (erro) {
    if (ehViolacaoUnica(erro)) return repetido(tipo, nome.data);
    throw erro;
  }
  return concluir(tipo, `"${nome.data}" criado.`);
}

export async function renomearCadastro(tipo: TipoCadastro, id: string, _: EstadoForm, dados: FormData): Promise<EstadoForm> {
  const admin = await exigirAdmin();
  if (!ehTipoCadastro(tipo) || !esquemaId.safeParse(id).success) return { erro: "Registro não encontrado." };
  const nome = preparar(tipo, dados);
  if (!nome.success) return { erro: primeiroErro(nome.error) };
  const tabela = TABELAS[tipo];
  try {
    const [antes] = await db.select({ nome: tabela.nome }).from(tabela).where(eq(tabela.id, id));
    if (!antes) return { erro: "Registro não encontrado." };
    if (antes.nome === nome.data) return { sucesso: "Nada mudou." };
    await db.update(tabela).set({ nome: nome.data }).where(eq(tabela.id, id));
    await registrarAuditoria(db, {
      usuarioId: admin.id,
      entidade: TIPOS_CADASTRO[tipo].singular,
      entidadeId: id,
      acao: "editar",
      antes: { Nome: antes.nome },
      depois: { Nome: nome.data },
      ip: await ipDaRequisicao(),
    });
  } catch (erro) {
    if (ehViolacaoUnica(erro)) return repetido(tipo, nome.data);
    throw erro;
  }
  return concluir(tipo, "Nome alterado.");
}

/** Define se a categoria segue as regras de computador, de monitor ou nenhuma. */
export async function mudarTipoCategoria(id: string, _: EstadoForm, dados: FormData): Promise<EstadoForm> {
  const admin = await exigirAdmin();
  const novo = z.enum(tipoCategoriaEnum.enumValues).safeParse(dados.get("tipoCategoria"));
  if (!esquemaId.safeParse(id).success || !novo.success) return { erro: "Tipo inválido." };
  const [antes] = await db.select({ nome: categorias.nome, tipo: categorias.tipo }).from(categorias).where(eq(categorias.id, id));
  if (!antes) return { erro: "Registro não encontrado." };
  if (antes.tipo === novo.data) return { sucesso: "Nada mudou." };
  await db.update(categorias).set({ tipo: novo.data }).where(eq(categorias.id, id));
  await registrarAuditoria(db, {
    usuarioId: admin.id,
    entidade: "categoria",
    entidadeId: id,
    acao: "editar",
    antes: { Nome: antes.nome, Tipo: antes.tipo },
    depois: { Nome: antes.nome, Tipo: novo.data },
    ip: await ipDaRequisicao(),
  });
  return concluir("categorias", "Tipo alterado.");
}

/** Desativar esconde dos menus de cadastro; os bens que já usam continuam como estão. */
export async function alternarCadastro(tipo: TipoCadastro, id: string): Promise<EstadoForm> {
  const admin = await exigirAdmin();
  if (!ehTipoCadastro(tipo) || !esquemaId.safeParse(id).success) return { erro: "Registro não encontrado." };
  const tabela = TABELAS[tipo];
  const [r] = await db
    .update(tabela)
    .set({ ativo: sql`not ${tabela.ativo}` })
    .where(eq(tabela.id, id))
    .returning({ ativo: tabela.ativo, nome: tabela.nome });
  if (!r) return { erro: "Registro não encontrado." };
  await registrarAuditoria(db, {
    usuarioId: admin.id,
    entidade: TIPOS_CADASTRO[tipo].singular,
    entidadeId: id,
    acao: r.ativo ? "reativar" : "desativar",
    depois: { Nome: r.nome },
    ip: await ipDaRequisicao(),
  });
  return concluir(tipo, r.ativo ? `"${r.nome}" reativado.` : `"${r.nome}" desativado.`);
}
