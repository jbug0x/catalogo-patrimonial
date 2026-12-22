// Preenchimento em lote: aplica os mesmos valores a vários bens, com o mesmo histórico
// (movimentação e auditoria por bem) de quem altera um por um.
import { eq, inArray } from "drizzle-orm";
import type { Bd } from "@/db/conexao";
import {
  bens,
  categorias,
  computadores,
  computadorMonitores,
  locais,
  movimentacoes,
  setores,
  type Conservacao,
} from "@/db/schema";
import { registrarAuditoria, type RegistroAuditoria } from "./auditoria";
import { rotuloConservacao } from "./bens";

export type MudancasLote = {
  /** null = não mexer no campo. */
  localId: string | null;
  setorId: string | null;
  conservacao: Conservacao | null;
  /** Só vale para computadores; os que já têm monitor informado nunca são alterados. */
  temMonitor: boolean | null;
  motivo: string;
  /** true = preenche só onde está em branco. */
  soVazios: boolean;
};

export class ErroLote extends Error {}

const emLotes = <T,>(lista: T[], tamanho = 500) =>
  Array.from({ length: Math.ceil(lista.length / tamanho) }, (_, i) => lista.slice(i * tamanho, (i + 1) * tamanho));

export async function aplicarLote(
  bd: Bd,
  idsPedidos: string[],
  m: MudancasLote,
  quem: { usuarioId: string; ip: string | null },
): Promise<{ alterados: number; iguais: number }> {
  const ids = [...new Set(idsPedidos)];

  return bd.transaction(async (tx) => {
    const nomesLocais = new Map((await tx.select().from(locais)).map((l) => [l.id, l]));
    const nomesSetores = new Map((await tx.select().from(setores)).map((s) => [s.id, s]));
    if ((m.localId && !nomesLocais.get(m.localId)?.ativo) || (m.setorId && !nomesSetores.get(m.setorId)?.ativo)) {
      throw new ErroLote("O local ou setor escolhido não existe mais ou foi desativado.");
    }

    // Trava as linhas: o "antes" do histórico é exatamente o que foi substituído.
    const atuais = await tx
      .select({ id: bens.id, localId: bens.localId, setorId: bens.setorId, conservacao: bens.conservacao, categoriaId: bens.categoriaId })
      .from(bens)
      .where(inArray(bens.id, ids))
      .orderBy(bens.id)
      .for("update");

    const muda = <T,>(atual: T | null, novo: T | null) => novo !== null && atual !== novo && (!m.soVazios || atual === null);
    const comLocal = atuais.filter((b) => muda(b.localId, m.localId));
    const comSetor = atuais.filter((b) => muda(b.setorId, m.setorId));
    const comConservacao = atuais.filter((b) => muda(b.conservacao, m.conservacao));

    // Computadores sem nenhum monitor citado.
    let comMonitor: { id: string; antes: boolean | null }[] = [];
    if (m.temMonitor !== null && atuais.length) {
      const tiposPc = new Set(
        (await tx.select({ id: categorias.id }).from(categorias).where(eq(categorias.tipo, "computador"))).map((c) => c.id),
      );
      const pcs = atuais.filter((b) => b.categoriaId && tiposPc.has(b.categoriaId)).map((b) => b.id);
      if (pcs.length) {
        const informado = new Map(
          (
            await tx
              .select({ id: computadores.bemId, tem: computadores.temMonitor })
              .from(computadores)
              .where(inArray(computadores.bemId, pcs))
          ).map((c) => [c.id, c.tem]),
        );
        const citados = new Set(
          (
            await tx
              .select({ id: computadorMonitores.computadorId })
              .from(computadorMonitores)
              .where(inArray(computadorMonitores.computadorId, pcs))
          ).map((c) => c.id),
        );
        comMonitor = pcs
          .filter((id) => !citados.has(id) && muda(informado.get(id) ?? null, m.temMonitor))
          .map((id) => ({ id, antes: informado.get(id) ?? null }));
      }
    }

    const idsDe = (l: { id: string }[]) => l.map((b) => b.id);
    const atualizar = async (lista: { id: string }[], valores: Partial<typeof bens.$inferInsert>) => {
      if (lista.length) await tx.update(bens).set({ ...valores, atualizadoPor: quem.usuarioId }).where(inArray(bens.id, idsDe(lista)));
    };
    await atualizar(comLocal, { localId: m.localId });
    await atualizar(comSetor, { setorId: m.setorId });
    await atualizar(comConservacao, { conservacao: m.conservacao });
    await atualizar(comMonitor, {});
    for (const lote of emLotes(comMonitor)) {
      await tx
        .insert(computadores)
        .values(lote.map((b) => ({ bemId: b.id, temMonitor: m.temMonitor })))
        .onConflictDoUpdate({ target: computadores.bemId, set: { temMonitor: m.temMonitor } });
    }

    // Histórico, um registro por bem.
    const noLocal = new Set(idsDe(comLocal));
    const noSetor = new Set(idsDe(comSetor));
    const movidos = atuais.filter((b) => noLocal.has(b.id) || noSetor.has(b.id));
    const movs = movidos.map((b) => ({
      bemId: b.id,
      usuarioId: quem.usuarioId,
      deLocalId: b.localId,
      paraLocalId: noLocal.has(b.id) ? m.localId : b.localId,
      deSetorId: b.setorId,
      paraSetorId: noSetor.has(b.id) ? m.setorId : b.setorId,
      motivo: m.motivo,
    }));
    for (const lote of emLotes(movs)) await tx.insert(movimentacoes).values(lote);

    const comum = { usuarioId: quem.usuarioId, entidade: "bem", ip: quem.ip };
    const nomeLocal = (id: string | null) => (id ? (nomesLocais.get(id)?.nome ?? null) : null);
    const nomeSetor = (id: string | null) => (id ? (nomesSetores.get(id)?.nome ?? null) : null);
    const registros: RegistroAuditoria[] = movs.map((v) => ({
      ...comum,
      entidadeId: v.bemId,
      acao: "mover",
      antes: { Local: nomeLocal(v.deLocalId), Setor: nomeSetor(v.deSetorId) },
      depois: { Local: nomeLocal(v.paraLocalId), Setor: nomeSetor(v.paraSetorId), Motivo: m.motivo },
    }));

    const editados = new Map<string, { antes: Record<string, unknown>; depois: Record<string, unknown> }>();
    const anotar = (id: string, campo: string, antes: unknown, depois: unknown) => {
      const e = editados.get(id) ?? { antes: {}, depois: {} };
      e.antes[campo] = antes;
      e.depois[campo] = depois;
      editados.set(id, e);
    };
    const simNao = (v: boolean | null) => (v === null ? null : v ? "Sim" : "Não");
    for (const b of comConservacao) anotar(b.id, "Conservação", rotuloConservacao(b.conservacao), rotuloConservacao(m.conservacao));
    for (const b of comMonitor) anotar(b.id, "Tem monitor secundário", simNao(b.antes), simNao(m.temMonitor));
    for (const [id, e] of editados) registros.push({ ...comum, entidadeId: id, acao: "editar", ...e });
    for (const lote of emLotes(registros)) await registrarAuditoria(tx, ...lote);

    const alterados = new Set([...idsDe(movidos), ...editados.keys()]).size;
    return { alterados, iguais: ids.length - alterados };
  });
}
