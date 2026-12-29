// Grava um plano de importação no banco, tudo numa transação só: ou entra tudo, ou nada.
import { createHash, randomUUID } from "node:crypto";
import { eq, isNull, sql } from "drizzle-orm";
import type { Bd, BdOuTransacao } from "@/db/conexao";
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
import { ligarMonitor } from "../monitores";
import { chaveDeNome, tipoCategoriaPeloNome } from "../patrimonio";
import { idTabela } from "./campos";
import type { PlanoImportacao } from "./planejar";

export const hashDoArquivo = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

export class ErroImportacao extends Error {}

/** Tabelas deste arquivo que já foram importadas: id da tabela → quando. */
export async function tabelasJaImportadas(bd: BdOuTransacao, hash: string) {
  const feitas = await bd
    .select({ resumo: importacoes.resumo, criadoEm: importacoes.criadoEm })
    .from(importacoes)
    .where(eq(importacoes.hashArquivo, hash));
  const mapa = new Map<string, Date>();
  for (const f of feitas) for (const id of (f.resumo as { tabelas?: string[] }).tabelas ?? []) mapa.set(id, f.criadoEm);
  return mapa;
}

/** Insere os nomes que faltam e devolve o mapa chave do nome → id, para todos. */
async function garantirNomes(
  tx: Parameters<Parameters<Bd["transaction"]>[0]>[0],
  tabela: typeof setores | typeof locais | typeof categorias,
  nomes: string[],
) {
  const ler = async () =>
    new Map((await tx.select({ id: tabela.id, nome: tabela.nome }).from(tabela)).map((l) => [chaveDeNome(l.nome), l.id]));
  const atuais = await ler();
  const faltam = nomes.filter((n) => !atuais.has(chaveDeNome(n)));
  if (!faltam.length) return atuais;
  const valores = faltam.map((nome) => (tabela === categorias ? { nome, tipo: tipoCategoriaPeloNome(nome) } : { nome }));
  await tx.insert(tabela).values(valores).onConflictDoNothing();
  return ler();
}

const emLotes = <T,>(lista: T[], tamanho = 500) =>
  Array.from({ length: Math.ceil(lista.length / tamanho) }, (_, i) => lista.slice(i * tamanho, (i + 1) * tamanho));

export async function executarImportacao(
  bd: Bd,
  plano: PlanoImportacao,
  arquivo: { nome: string; hash: string },
  quem: { usuarioId: string | null; ip?: string | null },
) {
  if (!plano.bens.length) throw new ErroImportacao("Não há nenhum bem novo para importar.");

  return bd.transaction(async (tx) => {
    // Duas confirmações do mesmo arquivo ao mesmo tempo: a segunda espera e é recusada.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${arquivo.hash}))`);
    const feitas = await tabelasJaImportadas(tx, arquivo.hash);
    const repetida = plano.tabelas.find((t) => feitas.has(idTabela(t)));
    if (repetida) throw new ErroImportacao(`A tabela "${repetida.aba}" deste arquivo já foi importada antes.`);

    const resumo = {
      abas: plano.abas,
      abasIgnoradas: plano.abasIgnoradas,
      bens: plano.bens.length,
      setores: plano.setores.length,
      locais: plano.locais.length,
      categorias: plano.categorias.length,
      jaExistentes: plano.jaExistentes.length,
      tabelas: plano.tabelas.map(idTabela),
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
    // Computadores já cadastrados que citam um monitor ainda não encontrado.
    const semVinculo = new Set(
      (
        await tx
          .select({ valor: computadorMonitores.valorOriginal })
          .from(computadorMonitores)
          .where(isNull(computadorMonitores.monitorId))
      ).map((l) => l.valor),
    );

    for (const lote of emLotes(plano.bens)) {
      await tx.insert(bens).values(
        lote.map((b) => ({
          id: id(b.ref),
          descricao: b.descricao,
          categoriaId: b.categoria ? idCategoria.get(chaveDeNome(b.categoria))! : null,
          marca: b.marca,
          modelo: b.modelo,
          numSerie: b.numSerie,
          origemId: b.origemId,
          conservacao: b.conservacao,
          status: b.status,
          localId: b.local ? idLocal.get(chaveDeNome(b.local))! : null,
          setorId: b.setor ? idSetor.get(chaveDeNome(b.setor))! : null,
          observacao: b.observacao,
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
          temMonitor: b.computador!.temMonitor,
        })),
      );
    }
    const monitores = pcs.flatMap((b) =>
      b.computador!.monitores.map((m) => ({
        computadorId: id(b.ref),
        // Fora do plano, a referência já é o id de um monitor do sistema.
        monitorId: m.monitorRef ? (idDoBem.get(m.monitorRef) ?? m.monitorRef) : null,
        valorOriginal: m.valorOriginal,
      })),
    );
    for (const lote of emLotes(monitores)) await tx.insert(computadorMonitores).values(lote);

    for (const b of plano.bens) {
      const citados = b.numeros.map((n) => n.numero).filter((n) => semVinculo.has(n));
      if (!citados.length || b.tipo !== "monitor") continue;
      for (const pc of await ligarMonitor(tx, id(b.ref), citados)) {
        await registrarAuditoria(tx, {
          usuarioId: quem.usuarioId,
          entidade: "bem",
          entidadeId: pc,
          acao: "editar",
          antes: { "Monitor ligado": null },
          depois: { "Monitor ligado": citados.join(" / ") },
          ip: quem.ip,
        });
      }
    }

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
