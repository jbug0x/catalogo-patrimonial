import "server-only";
import { aliasedTable, and, asc, count, desc, eq, ilike, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { fotosItem, historico, itens, salas, setores, usuarios } from "@/db/schema";
import type { FiltrosItens } from "./filtros-itens";

export type { FiltrosItens };

export async function categoriasUsadas() {
  const linhas = await db
    .selectDistinct({ categoria: itens.categoria })
    .from(itens)
    .where(isNotNull(itens.categoria))
    .orderBy(asc(itens.categoria));
  return linhas.map((l) => l.categoria!);
}

export async function obterItem(id: string) {
  const criador = aliasedTable(usuarios, "criador");
  const editor = aliasedTable(usuarios, "editor");

  const [item] = await db
    .select({
      id: itens.id,
      numPatrimonio: itens.numPatrimonio,
      numSerie: itens.numSerie,
      descricao: itens.descricao,
      categoria: itens.categoria,
      estado: itens.estado,
      observacao: itens.observacao,
      salaId: itens.salaId,
      sala: salas.nome,
      setorId: setores.id,
      setor: setores.nome,
      criadoEm: itens.criadoEm,
      atualizadoEm: itens.atualizadoEm,
      criadoPor: criador.nome,
      atualizadoPor: editor.nome,
    })
    .from(itens)
    .innerJoin(salas, eq(salas.id, itens.salaId))
    .innerJoin(setores, eq(setores.id, salas.setorId))
    .innerJoin(criador, eq(criador.id, itens.criadoPor))
    .innerJoin(editor, eq(editor.id, itens.atualizadoPor))
    .where(eq(itens.id, id));
  if (!item) return null;

  const [fotos, eventos] = await Promise.all([
    db
      .select({ chave: fotosItem.chave, chaveMiniatura: fotosItem.chaveMiniatura })
      .from(fotosItem)
      .where(eq(fotosItem.itemId, id))
      .orderBy(asc(fotosItem.criadoEm)),
    db
      .select({
        id: historico.id,
        acao: historico.acao,
        detalhes: historico.detalhes,
        criadoEm: historico.criadoEm,
        usuario: usuarios.nome,
      })
      .from(historico)
      .innerJoin(usuarios, eq(usuarios.id, historico.usuarioId))
      .where(eq(historico.itemId, id))
      .orderBy(desc(historico.criadoEm)),
  ]);

  return { ...item, fotos, historico: eventos };
}

export const ITENS_POR_PAGINA = 30;

function condicoes(f: FiltrosItens): SQL | undefined {
  const lista: (SQL | undefined)[] = [];
  if (f.busca) {
    // Escapa os curingas do LIKE digitados pelo usuário.
    const termo = `%${f.busca.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    lista.push(
      or(ilike(itens.numPatrimonio, termo), ilike(itens.numSerie, termo), ilike(itens.descricao, termo)),
    );
  }
  if (f.setorId) lista.push(eq(salas.setorId, f.setorId));
  if (f.salaId) lista.push(eq(itens.salaId, f.salaId));
  if (f.estado) lista.push(eq(itens.estado, f.estado));
  return and(...lista);
}

export async function listarItens(f: FiltrosItens, pagina: number) {
  const onde = condicoes(f);

  const [linhas, [total]] = await Promise.all([
    db
      .select({
        id: itens.id,
        numPatrimonio: itens.numPatrimonio,
        descricao: itens.descricao,
        estado: itens.estado,
        sala: salas.nome,
        setor: setores.nome,
        miniatura: sql<string | null>`(
          select ${fotosItem.chaveMiniatura} from ${fotosItem}
          where ${fotosItem.itemId} = ${itens.id}
          order by ${fotosItem.criadoEm} limit 1
        )`,
      })
      .from(itens)
      .innerJoin(salas, eq(salas.id, itens.salaId))
      .innerJoin(setores, eq(setores.id, salas.setorId))
      .where(onde)
      .orderBy(desc(itens.atualizadoEm))
      .limit(ITENS_POR_PAGINA)
      .offset((pagina - 1) * ITENS_POR_PAGINA),
    db
      .select({ n: count() })
      .from(itens)
      .innerJoin(salas, eq(salas.id, itens.salaId))
      .where(onde),
  ]);

  return { linhas, total: total.n };
}

/** Todos os setores e salas (inclusive inativos), para os filtros da listagem. */
export async function locaisParaFiltro() {
  return db
    .select({ setorId: setores.id, setor: setores.nome, salaId: salas.id, sala: salas.nome })
    .from(salas)
    .innerJoin(setores, eq(setores.id, salas.setorId))
    .orderBy(asc(sql`lower(${setores.nome})`), asc(sql`lower(${salas.nome})`));
}

/** Limite de segurança do relatório (cada linha pode levar uma miniatura). */
export const MAX_ITENS_RELATORIO = 20000;

/** Todos os itens que batem com os filtros, com o que o relatório precisa. */
export async function itensParaRelatorio(f: FiltrosItens) {
  const criador = aliasedTable(usuarios, "criador");
  const editor = aliasedTable(usuarios, "editor");

  return db
    .select({
      id: itens.id,
      numPatrimonio: itens.numPatrimonio,
      numSerie: itens.numSerie,
      descricao: itens.descricao,
      categoria: itens.categoria,
      estado: itens.estado,
      observacao: itens.observacao,
      setor: setores.nome,
      sala: salas.nome,
      criadoPor: criador.nome,
      criadoEm: itens.criadoEm,
      atualizadoPor: editor.nome,
      atualizadoEm: itens.atualizadoEm,
      totalFotos: sql<number>`(select count(*)::int from ${fotosItem} where ${fotosItem.itemId} = ${itens.id})`,
      foto: sql<string | null>`(
        select ${fotosItem.chave} from ${fotosItem}
        where ${fotosItem.itemId} = ${itens.id}
        order by ${fotosItem.criadoEm} limit 1
      )`,
      miniatura: sql<string | null>`(
        select ${fotosItem.chaveMiniatura} from ${fotosItem}
        where ${fotosItem.itemId} = ${itens.id}
        order by ${fotosItem.criadoEm} limit 1
      )`,
    })
    .from(itens)
    .innerJoin(salas, eq(salas.id, itens.salaId))
    .innerJoin(setores, eq(setores.id, salas.setorId))
    .innerJoin(criador, eq(criador.id, itens.criadoPor))
    .innerJoin(editor, eq(editor.id, itens.atualizadoPor))
    .where(condicoes(f))
    .orderBy(asc(sql`lower(${setores.nome})`), asc(sql`lower(${salas.nome})`), asc(itens.numPatrimonio))
    .limit(MAX_ITENS_RELATORIO + 1);
}

/** Nome legível do local filtrado (para o cabeçalho do relatório). */
export async function nomeDoFiltroDeLocal(f: FiltrosItens) {
  if (f.salaId) {
    const [l] = await db
      .select({ setor: setores.nome, sala: salas.nome })
      .from(salas)
      .innerJoin(setores, eq(setores.id, salas.setorId))
      .where(eq(salas.id, f.salaId));
    return l ? `${l.setor} / ${l.sala}` : null;
  }
  if (f.setorId) {
    const [s] = await db.select({ nome: setores.nome }).from(setores).where(eq(setores.id, f.setorId));
    return s ? `${s.nome} (todas as salas)` : null;
  }
  return null;
}
