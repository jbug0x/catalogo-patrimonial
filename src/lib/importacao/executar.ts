// Grava um plano de importação no banco, tudo numa transação só: ou entra tudo, ou nada.
import { createHash, randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import type { Bd } from "@/db/conexao";
import {
  bemNumeros,
  bens,
  categorias,
  computadores,
  computadorMonitores,
  importacaoLinhas,
  importacoes,
  locais,
  setores,
} from "@/db/schema";
import { registrarAuditoria } from "../auditoria";
import type { PlanoImportacao } from "./planejar";

export const hashDoArquivo = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

export class ErroImportacao extends Error {}

export async function importacaoExistente(bd: Bd, hash: string) {
  const [linha] = await bd
    .select({ id: importacoes.id, criadoEm: importacoes.criadoEm })
    .from(importacoes)
    .where(eq(importacoes.hashArquivo, hash));
  return linha ?? null;
}

/** Insere os nomes que faltam e devolve o mapa nome (minúsculo) → id, para todos. */
async function garantirNomes(
  tx: Parameters<Parameters<Bd["transaction"]>[0]>[0],
  tabela: typeof setores | typeof locais | typeof categorias,
  nomes: string[],
) {
  if (nomes.length) await tx.insert(tabela).values(nomes.map((nome) => ({ nome }))).onConflictDoNothing();
  const todos = await tx.select({ id: tabela.id, nome: tabela.nome }).from(tabela);
  return new Map(todos.map((l) => [l.nome.toLowerCase(), l.id]));
}

const emLotes = <T,>(lista: T[], tamanho = 500) =>
  Array.from({ length: Math.ceil(lista.length / tamanho) }, (_, i) => lista.slice(i * tamanho, (i + 1) * tamanho));

export async function executarImportacao(
  bd: Bd,
  plano: PlanoImportacao,
  arquivo: { nome: string; hash: string },
  quem: { usuarioId: string | null; ip?: string | null },
) {
  if (await importacaoExistente(bd, arquivo.hash)) {
    throw new ErroImportacao("Este arquivo já foi importado antes.");
  }

  return bd.transaction(async (tx) => {
    const resumo = {
      abas: plano.abas,
      abasIgnoradas: plano.abasIgnoradas,
      bens: plano.bens.length,
      setores: plano.setores.length,
      locais: plano.locais.length,
      categorias: plano.categorias.length,
    };
    const [imp] = await tx
      .insert(importacoes)
      .values({ nomeArquivo: arquivo.nome, hashArquivo: arquivo.hash, usuarioId: quem.usuarioId, resumo })
      .returning({ id: importacoes.id });

    const idSetor = await garantirNomes(tx, setores, plano.setores);
    const idLocal = await garantirNomes(tx, locais, plano.locais);
    const idCategoria = await garantirNomes(tx, categorias, plano.categorias);

    // Ids gerados aqui, para ligar números, computadores e monitores sem depender da ordem do RETURNING.
    const idDoBem = new Map(plano.bens.map((b) => [b.ref, randomUUID()]));
    const id = (ref: string) => idDoBem.get(ref)!;

    for (const lote of emLotes(plano.bens)) {
      await tx.insert(bens).values(
        lote.map((b) => ({
          id: id(b.ref),
          descricao: b.descricao,
          categoriaId: b.categoria ? idCategoria.get(b.categoria.toLowerCase())! : null,
          marca: b.marca,
          modelo: b.modelo,
          numSerie: b.numSerie,
          origem: b.origem,
          conservacao: b.conservacao,
          status: b.status,
          localId: b.local ? idLocal.get(b.local.toLowerCase())! : null,
          setorId: b.setor ? idSetor.get(b.setor.toLowerCase())! : null,
          importacaoId: imp.id,
          criadoPor: quem.usuarioId,
          atualizadoPor: quem.usuarioId,
        })),
      );
    }

    const numeros = plano.bens.flatMap((b) => b.numeros.map((n) => ({ ...n, bemId: id(b.ref) })));
    for (const lote of emLotes(numeros)) await tx.insert(bemNumeros).values(lote);

    const pcs = plano.bens.filter((b) => b.computador);
    for (const lote of emLotes(pcs)) {
      await tx.insert(computadores).values(
        lote.map((b) => ({
          bemId: id(b.ref),
          nomeRede: b.computador!.nomeRede,
          licenca: b.computador!.licenca,
          guiche: b.computador!.guiche,
        })),
      );
    }
    const monitores = pcs.flatMap((b) =>
      b.computador!.monitores.map((m) => ({
        computadorId: id(b.ref),
        monitorId: m.monitorRef ? id(m.monitorRef) : null,
        valorOriginal: m.valorOriginal,
      })),
    );
    for (const lote of emLotes(monitores)) await tx.insert(computadorMonitores).values(lote);

    for (const lote of emLotes(plano.bens)) {
      await tx.insert(importacaoLinhas).values(
        lote.map((b) => ({
          importacaoId: imp.id,
          aba: b.aba,
          linha: b.linha,
          dados: b.dados,
          observacoes: b.observacoes,
          bemId: id(b.ref),
        })),
      );
    }

    await registrarAuditoria(tx, {
      usuarioId: quem.usuarioId,
      entidade: "importacao",
      entidadeId: imp.id,
      acao: "importar",
      depois: { arquivo: arquivo.nome, ...resumo },
      ip: quem.ip,
    });

    // Confere que o banco tem o que o plano diz (proteção contra erro silencioso).
    const [{ total }] = await tx
      .select({ total: sql<number>`count(*)::int` })
      .from(bens)
      .where(eq(bens.importacaoId, imp.id));
    if (total !== plano.bens.length) throw new ErroImportacao("Contagem de bens não confere; nada foi gravado.");

    return { importacaoId: imp.id, resumo };
  });
}
