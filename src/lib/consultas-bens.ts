import "server-only";
import { aliasedTable, and, asc, count, desc, eq, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  auditoria,
  bemNumeros,
  bens,
  categorias,
  computadores,
  computadorMonitores,
  fotosBem,
  importacaoLinhas,
  locais,
  movimentacoes,
  origens,
  setores,
  usuarios,
  type Conservacao,
  type StatusBem,
} from "@/db/schema";
import { rotuloDoBem } from "./pendencias-bd";
import { conferirNumero } from "./regras";
import { lerRegras } from "./regras-bd";
import type { LinhaResumo } from "./resumo";

export type FiltrosBens = {
  busca?: string;
  /** uuid, ou "sem". */
  categoriaId?: string;
  /** uuid, ou "sem" para bens sem local. */
  localId?: string;
  setorId?: string;
  status?: StatusBem;
  origemId?: string;
  conservacao?: Conservacao | "sem";
  /** Só estes bens (ex.: os que têm pendência). */
  ids?: string[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUS_VALIDOS = ["ativo", "guardado", "em_manutencao", "emprestado", "para_baixa", "baixado"];
const CONSERVACOES_VALIDAS = ["otimo", "bom", "regular", "ruim", "inservivel", "sem"];

/** Lê os filtros da URL, descartando valores inválidos. */
export function lerFiltros(sp: Record<string, string | string[] | undefined>) {
  const um = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
  };
  const idOuSem = (v: string) => (v === "sem" || UUID.test(v) ? v : undefined);
  const parametros = {
    q: um("q").slice(0, 100),
    categoria: idOuSem(um("categoria")) ?? "",
    local: idOuSem(um("local")) ?? "",
    setor: idOuSem(um("setor")) ?? "",
    status: STATUS_VALIDOS.includes(um("status")) ? um("status") : "",
    origem: UUID.test(um("origem")) ? um("origem") : "",
    conservacao: CONSERVACOES_VALIDAS.includes(um("conservacao")) ? um("conservacao") : "",
    pendentes: um("pendentes") === "1" ? "1" : "",
  };
  const filtros: FiltrosBens = {
    busca: parametros.q || undefined,
    categoriaId: parametros.categoria || undefined,
    localId: parametros.local || undefined,
    setorId: parametros.setor || undefined,
    status: (parametros.status || undefined) as StatusBem | undefined,
    origemId: parametros.origem || undefined,
    conservacao: (parametros.conservacao || undefined) as FiltrosBens["conservacao"],
  };
  return { filtros, parametros };
}

export function queryDosFiltros(p: Record<string, string>, extra: Record<string, string> = {}) {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...p, ...extra })) if (v) s.set(k, v);
  return s.toString();
}

function condicoes(f: FiltrosBens): SQL | undefined {
  const lista: (SQL | undefined)[] = [];
  if (f.busca) {
    // Escapa os curingas do LIKE digitados pelo usuário; compara sem acentos.
    const termo = `%${f.busca.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const campo = (c: unknown) => sql`sem_acento(coalesce(${c}, '')) ilike sem_acento(${termo})`;
    lista.push(
      or(
        sql`exists (select 1 from ${bemNumeros} where ${bemNumeros.bemId} = ${bens.id} and ${bemNumeros.numero} ilike ${termo})`,
        sql`${bens.codigo} ilike ${termo}`,
        campo(bens.descricao),
        campo(bens.marca),
        campo(bens.modelo),
        campo(bens.numSerie),
        campo(computadores.nomeRede),
        campo(categorias.nome),
        campo(locais.nome),
        campo(setores.nome),
      ),
    );
  }
  if (f.categoriaId) lista.push(f.categoriaId === "sem" ? isNull(bens.categoriaId) : eq(bens.categoriaId, f.categoriaId));
  if (f.localId) lista.push(f.localId === "sem" ? isNull(bens.localId) : eq(bens.localId, f.localId));
  if (f.setorId) lista.push(f.setorId === "sem" ? isNull(bens.setorId) : eq(bens.setorId, f.setorId));
  if (f.status) lista.push(eq(bens.status, f.status));
  if (f.origemId) lista.push(eq(bens.origemId, f.origemId));
  if (f.conservacao) lista.push(f.conservacao === "sem" ? isNull(bens.conservacao) : eq(bens.conservacao, f.conservacao));
  if (f.ids) lista.push(inArray(bens.id, f.ids));
  return and(...lista);
}

const principal = sql<string | null>`(select ${bemNumeros.numero} from ${bemNumeros}
  where ${bemNumeros.bemId} = ${bens.id} and ${bemNumeros.tipo} = 'principal' limit 1)`;

export const BENS_POR_PAGINA = 40;

export async function listarBens(f: FiltrosBens, pagina: number) {
  const onde = condicoes(f);
  const base = () =>
    db
      .select({
        id: bens.id,
        codigo: bens.codigo,
        descricao: bens.descricao,
        status: bens.status,
        // Só a que foge do comum aparece na lista.
        outraOrigem: sql<string | null>`case when not ${origens.padrao} then ${origens.nome} end`,
        categoria: categorias.nome,
        local: locais.nome,
        setor: setores.nome,
        nomeRede: computadores.nomeRede,
        numero: principal,
        semPatrimonio: bens.semPatrimonio,
        miniatura: sql<string | null>`(select ${fotosBem.chaveMiniatura} from ${fotosBem}
          where ${fotosBem.bemId} = ${bens.id} order by ${fotosBem.criadoEm} limit 1)`,
      })
      .from(bens)
      .innerJoin(origens, eq(origens.id, bens.origemId))
      .leftJoin(categorias, eq(categorias.id, bens.categoriaId))
      .leftJoin(locais, eq(locais.id, bens.localId))
      .leftJoin(setores, eq(setores.id, bens.setorId))
      .leftJoin(computadores, eq(computadores.bemId, bens.id));

  const [linhas, [{ total }]] = await Promise.all([
    base()
      .where(onde)
      .orderBy(asc(bens.codigo))
      .limit(BENS_POR_PAGINA)
      .offset((pagina - 1) * BENS_POR_PAGINA),
    db
      .select({ total: count() })
      .from(bens)
      .innerJoin(origens, eq(origens.id, bens.origemId))
      .leftJoin(categorias, eq(categorias.id, bens.categoriaId))
      .leftJoin(locais, eq(locais.id, bens.localId))
      .leftJoin(setores, eq(setores.id, bens.setorId))
      .leftJoin(computadores, eq(computadores.bemId, bens.id))
      .where(onde),
  ]);
  return { linhas: linhas.map((l) => ({ ...l, rotulo: rotuloDoBem(l) })), total };
}

/** Ids de todos os bens do filtro, sem paginar (para selecionar todos). */
export async function idsDoFiltro(f: FiltrosBens) {
  const linhas = await db
    .select({ id: bens.id })
    .from(bens)
    .leftJoin(categorias, eq(categorias.id, bens.categoriaId))
    .leftJoin(locais, eq(locais.id, bens.localId))
    .leftJoin(setores, eq(setores.id, bens.setorId))
    .leftJoin(computadores, eq(computadores.bemId, bens.id))
    .where(condicoes(f));
  return linhas.map((l) => l.id);
}

/** Todos os bens do filtro com os campos do Resumo e do Excel. */
export async function linhasDoResumo(f: FiltrosBens): Promise<LinhaResumo[]> {
  return db
    .select({
      id: bens.id,
      codigo: bens.codigo,
      numero: principal,
      semPatrimonio: bens.semPatrimonio,
      outrosNumeros: sql<string | null>`(select string_agg(${bemNumeros.numero}, ' / ' order by ${bemNumeros.criadoEm}, ${bemNumeros.numero})
        from ${bemNumeros} where ${bemNumeros.bemId} = ${bens.id} and ${bemNumeros.tipo} = 'secundario')`,
      descricao: bens.descricao,
      categoriaId: bens.categoriaId,
      categoria: categorias.nome,
      tipo: categorias.tipo,
      marca: bens.marca,
      modelo: bens.modelo,
      numSerie: bens.numSerie,
      setorId: bens.setorId,
      setor: setores.nome,
      localId: bens.localId,
      local: locais.nome,
      conservacao: bens.conservacao,
      status: bens.status,
      origem: origens.nome,
      observacao: bens.observacao,
      nomeRede: computadores.nomeRede,
      licenca: computadores.licenca,
      guiche: computadores.guiche,
      temMonitor: sql<boolean | null>`case when exists (select 1 from ${computadorMonitores}
        where ${computadorMonitores.computadorId} = ${bens.id}) then true else ${computadores.temMonitor} end`,
      monitorMesmoPatrimonio: sql<boolean>`coalesce(${computadores.monitorMesmoPatrimonio}, false)`,
      monitorSemPatrimonio: sql<boolean>`coalesce(${computadores.monitorSemPatrimonio}, false)`,
    })
    .from(bens)
    .innerJoin(origens, eq(origens.id, bens.origemId))
    .leftJoin(categorias, eq(categorias.id, bens.categoriaId))
    .leftJoin(locais, eq(locais.id, bens.localId))
    .leftJoin(setores, eq(setores.id, bens.setorId))
    .leftJoin(computadores, eq(computadores.bemId, bens.id))
    .where(condicoes(f))
    .orderBy(asc(bens.codigo));
}

/** Setores, locais, categorias e origens para menus e filtros. */
export async function opcoesDeCadastro(apenasAtivos = true) {
  const ordem = <T extends { nome: string }>(l: T[]) =>
    l.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }));
  const sel = (t: typeof setores | typeof locais) =>
    db
      .select({ id: t.id, nome: t.nome, ativo: t.ativo })
      .from(t)
      .where(apenasAtivos ? eq(t.ativo, true) : undefined);
  const [s, l, c, { origens: o }] = await Promise.all([
    sel(setores),
    sel(locais),
    db
      .select({ id: categorias.id, nome: categorias.nome, ativo: categorias.ativo, tipo: categorias.tipo })
      .from(categorias)
      .where(apenasAtivos ? eq(categorias.ativo, true) : undefined),
    lerRegras(db),
  ]);
  return { setores: ordem(s), locais: ordem(l), categorias: ordem(c), origens: o.filter((x) => x.ativo || !apenasAtivos) };
}

export async function obterBem(id: string) {
  const criador = aliasedTable(usuarios, "criador");
  const [bem] = await db
    .select({
      id: bens.id,
      codigo: bens.codigo,
      descricao: bens.descricao,
      categoriaId: bens.categoriaId,
      categoria: categorias.nome,
      tipo: categorias.tipo,
      marca: bens.marca,
      modelo: bens.modelo,
      numSerie: bens.numSerie,
      semPatrimonio: bens.semPatrimonio,
      origemId: bens.origemId,
      origem: origens.nome,
      conservacao: bens.conservacao,
      status: bens.status,
      localId: bens.localId,
      local: locais.nome,
      setorId: bens.setorId,
      setor: setores.nome,
      observacao: bens.observacao,
      importacaoId: bens.importacaoId,
      criadoEm: bens.criadoEm,
      atualizadoEm: bens.atualizadoEm,
      criadoPor: criador.nome,
    })
    .from(bens)
    .innerJoin(origens, eq(origens.id, bens.origemId))
    .leftJoin(categorias, eq(categorias.id, bens.categoriaId))
    .leftJoin(locais, eq(locais.id, bens.localId))
    .leftJoin(setores, eq(setores.id, bens.setorId))
    .leftJoin(criador, eq(criador.id, bens.criadoPor))
    .where(eq(bens.id, id));
  if (!bem) return null;

  const deLocal = aliasedTable(locais, "de_local");
  const paraLocal = aliasedTable(locais, "para_local");
  const deSetor = aliasedTable(setores, "de_setor");
  const paraSetor = aliasedTable(setores, "para_setor");
  const monitor = aliasedTable(bens, "monitor");
  const pc = aliasedTable(computadores, "pc");

  const [numeros, computador, fotos, movs, eventos, origemPlanilha, regras] = await Promise.all([
    db
      .select({ numero: bemNumeros.numero, tipo: bemNumeros.tipo })
      .from(bemNumeros)
      .where(eq(bemNumeros.bemId, id))
      .orderBy(asc(bemNumeros.tipo), asc(bemNumeros.criadoEm)),
    db.select().from(computadores).where(eq(computadores.bemId, id)),
    db
      .select({ chave: fotosBem.chave, chaveMiniatura: fotosBem.chaveMiniatura })
      .from(fotosBem)
      .where(eq(fotosBem.bemId, id))
      .orderBy(asc(fotosBem.criadoEm)),
    db
      .select({
        id: movimentacoes.id,
        motivo: movimentacoes.motivo,
        criadoEm: movimentacoes.criadoEm,
        usuario: usuarios.nome,
        deLocal: deLocal.nome,
        paraLocal: paraLocal.nome,
        deSetor: deSetor.nome,
        paraSetor: paraSetor.nome,
      })
      .from(movimentacoes)
      .leftJoin(usuarios, eq(usuarios.id, movimentacoes.usuarioId))
      .leftJoin(deLocal, eq(deLocal.id, movimentacoes.deLocalId))
      .leftJoin(paraLocal, eq(paraLocal.id, movimentacoes.paraLocalId))
      .leftJoin(deSetor, eq(deSetor.id, movimentacoes.deSetorId))
      .leftJoin(paraSetor, eq(paraSetor.id, movimentacoes.paraSetorId))
      .where(eq(movimentacoes.bemId, id))
      .orderBy(desc(movimentacoes.criadoEm)),
    db
      .select({
        id: auditoria.id,
        acao: auditoria.acao,
        antes: auditoria.antes,
        depois: auditoria.depois,
        criadoEm: auditoria.criadoEm,
        usuario: usuarios.nome,
      })
      .from(auditoria)
      .leftJoin(usuarios, eq(usuarios.id, auditoria.usuarioId))
      .where(and(eq(auditoria.entidade, "bem"), eq(auditoria.entidadeId, id)))
      .orderBy(desc(auditoria.criadoEm))
      .limit(50),
    db
      .select({ aba: importacaoLinhas.aba, linha: importacaoLinhas.linha, dados: importacaoLinhas.dados, observacoes: importacaoLinhas.observacoes })
      .from(importacaoLinhas)
      .where(eq(importacaoLinhas.bemId, id)),
    lerRegras(db),
  ]);

  // Monitores deste computador, e computadores que usam este bem como monitor.
  const [monitores, usadoPor] = await Promise.all([
    computador.length
      ? db
          .select({
            id: computadorMonitores.id,
            monitorId: computadorMonitores.monitorId,
            valorOriginal: computadorMonitores.valorOriginal,
            descricao: monitor.descricao,
            codigo: monitor.codigo,
            numero: sql<string | null>`(select ${bemNumeros.numero} from ${bemNumeros}
              where ${bemNumeros.bemId} = ${monitor.id} and ${bemNumeros.tipo} = 'principal' limit 1)`,
          })
          .from(computadorMonitores)
          .leftJoin(monitor, eq(monitor.id, computadorMonitores.monitorId))
          .where(eq(computadorMonitores.computadorId, id))
      : Promise.resolve([]),
    db
      .select({ id: pc.bemId, nomeRede: pc.nomeRede })
      .from(computadorMonitores)
      .innerJoin(pc, eq(pc.bemId, computadorMonitores.computadorId))
      .where(eq(computadorMonitores.monitorId, id)),
  ]);

  return {
    ...bem,
    numeros: numeros.map((n) => ({ ...n, ...conferirNumero(n.numero, bem.origemId, regras.formatos) })),
    // Categoria que virou "computador" depois do cadastro: ainda não há linha própria.
    computador: computador[0]
      ? { ...computador[0], monitores }
      : bem.tipo === "computador"
        ? { bemId: id, nomeRede: null, licenca: null, guiche: null, temMonitor: null, monitorMesmoPatrimonio: false, monitorSemPatrimonio: false, monitores }
        : null,
    usadoPor,
    fotos,
    movimentacoes: movs,
    eventos,
    origemPlanilha: origemPlanilha[0] ?? null,
  };
}

export type BemDetalhado = NonNullable<Awaited<ReturnType<typeof obterBem>>>;

/** Licenças já usadas, para sugerir no cadastro de computador. */
export async function licencasUsadas() {
  const l = await db
    .selectDistinct({ licenca: computadores.licenca })
    .from(computadores)
    .where(sql`${computadores.licenca} is not null`);
  return l.map((x) => x.licenca!).sort();
}
