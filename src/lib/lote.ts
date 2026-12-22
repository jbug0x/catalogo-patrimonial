// Preenchimento em lote: aplica os mesmos valores a vários bens, com o mesmo histórico
// (movimentação e auditoria por bem) de quem altera um por um.
import { and, eq, inArray } from "drizzle-orm";
import type { Bd } from "@/db/conexao";
import {
  bemNumeros,
  bens,
  categorias,
  computadores,
  computadorMonitores,
  locais,
  movimentacoes,
  setores,
  type Conservacao,
  type StatusBem,
} from "@/db/schema";
import { registrarAuditoria, type RegistroAuditoria } from "./auditoria";
import { gravarResposta, rotuloConservacao, rotuloMonitor, rotuloStatus, type RespostaMonitor } from "./bens";
import { ehMonitorSemNumero } from "./pendencias";

export type MudancasLote = {
  /** null = não mexer no campo. */
  localId: string | null;
  setorId: string | null;
  conservacao: Conservacao | null;
  /** Todo bem tem status: quando informado, troca sempre, mesmo com `soVazios`. */
  status: StatusBem | null;
  /**
   * Só vale para computadores; os que já têm monitor informado nunca são alterados.
   * "mesmo" e "sem" (patrimônio do computador, ou nenhum) também resolvem os citados sem número ("X").
   */
  temMonitor: RespostaMonitor;
  /** true = marcar que não tem patrimônio; bens com número nunca são alterados. */
  semPatrimonio: boolean;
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
      .select({ id: bens.id, localId: bens.localId, setorId: bens.setorId, conservacao: bens.conservacao, status: bens.status, semPatrimonio: bens.semPatrimonio, categoriaId: bens.categoriaId })
      .from(bens)
      .where(inArray(bens.id, ids))
      .orderBy(bens.id)
      .for("update");

    const muda = <T,>(atual: T | null, novo: T | null) => novo !== null && atual !== novo && (!m.soVazios || atual === null);
    const comLocal = atuais.filter((b) => muda(b.localId, m.localId));
    const comSetor = atuais.filter((b) => muda(b.setorId, m.setorId));
    const comConservacao = atuais.filter((b) => muda(b.conservacao, m.conservacao));
    const novoStatus = m.status;
    const comStatus = novoStatus ? atuais.filter((b) => b.status !== novoStatus) : [];

    let semNumero: { id: string }[] = [];
    if (m.semPatrimonio && atuais.length) {
      const comNumero = new Set(
        (
          await tx
            .select({ id: bemNumeros.bemId })
            .from(bemNumeros)
            .where(and(inArray(bemNumeros.bemId, ids), eq(bemNumeros.tipo, "principal")))
        ).map((x) => x.id),
      );
      semNumero = atuais.filter((b) => !b.semPatrimonio && !comNumero.has(b.id));
    }

    // Computadores sem nenhum monitor citado.
    const dispensaCadastro = m.temMonitor === "mesmo" || m.temMonitor === "sem";
    const doMonitor = gravarResposta(m.temMonitor);
    let comMonitor: { id: string; antes: string | null }[] = [];
    if (m.temMonitor !== null && atuais.length) {
      const tiposPc = new Set(
        (await tx.select({ id: categorias.id }).from(categorias).where(eq(categorias.tipo, "computador"))).map((c) => c.id),
      );
      const pcs = atuais.filter((b) => b.categoriaId && tiposPc.has(b.categoriaId)).map((b) => b.id);
      if (pcs.length) {
        const informado = new Map(
          (
            await tx
              .select({
                id: computadores.bemId,
                temMonitor: computadores.temMonitor,
                monitorMesmoPatrimonio: computadores.monitorMesmoPatrimonio,
                monitorSemPatrimonio: computadores.monitorSemPatrimonio,
              })
              .from(computadores)
              .where(inArray(computadores.bemId, pcs))
          ).map((c) => [c.id, c]),
        );
        const citados = new Set(
          (
            await tx
              .select({
                id: computadorMonitores.computadorId,
                monitorId: computadorMonitores.monitorId,
                valor: computadorMonitores.valorOriginal,
              })
              .from(computadorMonitores)
              .where(inArray(computadorMonitores.computadorId, pcs))
          )
            .filter((c) => !dispensaCadastro || c.monitorId || !ehMonitorSemNumero((c.valor ?? "").trim()))
            .map((c) => c.id),
        );
        comMonitor = pcs
          .filter((id) => {
            if (citados.has(id)) return false;
            const atual = informado.get(id);
            if (!dispensaCadastro) return muda(atual?.temMonitor ?? null, doMonitor.temMonitor);
            if (rotuloMonitor(atual) === rotuloMonitor(doMonitor)) return false;
            // "Tem" sem dizer qual ainda está incompleto; trocar uma resposta completa precisa de Substituir.
            const incompleto = !atual || atual.temMonitor === null || rotuloMonitor(atual) === "Sim";
            return incompleto || !m.soVazios;
          })
          .map((id) => ({ id, antes: rotuloMonitor(informado.get(id)) }));
      }
    }

    const idsDe = (l: { id: string }[]) => l.map((b) => b.id);
    const atualizar = async (lista: { id: string }[], valores: Partial<typeof bens.$inferInsert>) => {
      if (lista.length) await tx.update(bens).set({ ...valores, atualizadoPor: quem.usuarioId }).where(inArray(bens.id, idsDe(lista)));
    };
    await atualizar(comLocal, { localId: m.localId });
    await atualizar(comSetor, { setorId: m.setorId });
    await atualizar(comConservacao, { conservacao: m.conservacao });
    if (novoStatus) await atualizar(comStatus, { status: novoStatus });
    await atualizar(semNumero, { semPatrimonio: true });
    await atualizar(comMonitor, {});
    for (const lote of emLotes(comMonitor)) {
      await tx
        .insert(computadores)
        .values(lote.map((b) => ({ bemId: b.id, ...doMonitor })))
        .onConflictDoUpdate({ target: computadores.bemId, set: doMonitor });
      // Sobram só os citados sem número, que esta resposta substitui.
      if (dispensaCadastro) {
        await tx.delete(computadorMonitores).where(inArray(computadorMonitores.computadorId, idsDe(lote)));
      }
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
    for (const b of comConservacao) anotar(b.id, "Conservação", rotuloConservacao(b.conservacao), rotuloConservacao(m.conservacao));
    if (novoStatus) {
      for (const b of comStatus) anotar(b.id, "Status", rotuloStatus(b.status).rotulo, rotuloStatus(novoStatus).rotulo);
    }
    for (const b of semNumero) anotar(b.id, "Sem patrimônio", null, "Sim");
    for (const b of comMonitor) anotar(b.id, "Tem monitor secundário", b.antes, rotuloMonitor(doMonitor));
    for (const [id, e] of editados) registros.push({ ...comum, entidadeId: id, acao: "editar", ...e });
    for (const lote of emLotes(registros)) await registrarAuditoria(tx, ...lote);

    const alterados = new Set([...idsDe(movidos), ...editados.keys()]).size;
    return { alterados, iguais: ids.length - alterados };
  });
}
