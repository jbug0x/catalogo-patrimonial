// Exclusão definitiva de um bem cadastrado por engano. Bem que saiu de uso não é excluído:
// fica com status "Baixado".
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Bd } from "@/db/conexao";
import {
  bemNumeros,
  bens,
  categorias,
  computadores,
  computadorMonitores,
  fotosBem,
  locais,
  movimentacoes,
  origens,
  setores,
} from "@/db/schema";
import { registrarAuditoria } from "./auditoria";
import { rotuloConservacao, rotuloMonitor, rotuloStatus } from "./bens";
import { ligarMonitor } from "./monitores";

/**
 * Apaga o bem com números, fotos, dados de computador e movimentações, e guarda um retrato
 * dele na auditoria. Computadores que usavam o monitor excluído continuam citando o número:
 * se restar um só monitor com ele (o outro era repetido), o vínculo passa para esse; senão,
 * vira pendência. Devolve os arquivos das fotos, para apagar depois, ou null se o bem não existe.
 */
export async function excluirBem(
  bd: Bd,
  id: string,
  motivo: string,
  quem: { usuarioId: string; ip: string | null },
): Promise<{ codigo: string; arquivos: string[] } | null> {
  return bd.transaction(async (tx) => {
    const [bem] = await tx.select().from(bens).where(eq(bens.id, id)).for("update");
    if (!bem) return null;

    const [categoria] = bem.categoriaId ? await tx.select().from(categorias).where(eq(categorias.id, bem.categoriaId)) : [];
    const [local] = bem.localId ? await tx.select().from(locais).where(eq(locais.id, bem.localId)) : [];
    const [setor] = bem.setorId ? await tx.select().from(setores).where(eq(setores.id, bem.setorId)) : [];
    const [origem] = await tx.select().from(origens).where(eq(origens.id, bem.origemId));
    const [pc] = await tx.select().from(computadores).where(eq(computadores.bemId, id));
    const numeros = await tx.select({ numero: bemNumeros.numero, tipo: bemNumeros.tipo }).from(bemNumeros).where(eq(bemNumeros.bemId, id));
    const fotos = await tx.select().from(fotosBem).where(eq(fotosBem.bemId, id));
    const movs = await tx.select({ id: movimentacoes.id }).from(movimentacoes).where(eq(movimentacoes.bemId, id));
    const monitores = await tx
      .select({ valor: computadorMonitores.valorOriginal, codigo: bens.codigo, numero: bemNumeros.numero })
      .from(computadorMonitores)
      .leftJoin(bens, eq(bens.id, computadorMonitores.monitorId))
      .leftJoin(bemNumeros, and(eq(bemNumeros.bemId, computadorMonitores.monitorId), eq(bemNumeros.tipo, "principal")))
      .where(eq(computadorMonitores.computadorId, id));
    const principal = numeros.find((n) => n.tipo === "principal")?.numero ?? null;

    await registrarAuditoria(tx, {
      usuarioId: quem.usuarioId,
      entidade: "bem",
      entidadeId: id,
      acao: "excluir",
      antes: {
        Código: bem.codigo,
        Patrimônio: principal,
        "Sem patrimônio": bem.semPatrimonio ? "Sim" : null,
        "Outros números": numeros.filter((n) => n.tipo === "secundario").map((n) => n.numero),
        Descrição: bem.descricao,
        Categoria: categoria?.nome ?? null,
        Marca: bem.marca,
        Modelo: bem.modelo,
        "Nº de série": bem.numSerie,
        Origem: origem.nome,
        Conservação: rotuloConservacao(bem.conservacao),
        Status: rotuloStatus(bem.status).rotulo,
        Local: local?.nome ?? null,
        Setor: setor?.nome ?? null,
        Observação: bem.observacao,
        ...(pc
          ? {
              "Nome na rede": pc.nomeRede,
              Licença: pc.licenca,
              Guichê: pc.guiche,
              "Tem monitor secundário": rotuloMonitor(pc),
              Monitores: monitores.map((m) => m.numero ?? m.codigo ?? m.valor ?? ""),
            }
          : {}),
        Fotos: fotos.length,
        Movimentações: movs.length,
      },
      depois: { Motivo: motivo },
      ip: quem.ip,
    });

    // Vínculos em que este bem era o monitor: ficam só com o número citado.
    const usos = await tx
      .select({ id: computadorMonitores.id, computadorId: computadorMonitores.computadorId, valor: computadorMonitores.valorOriginal })
      .from(computadorMonitores)
      .where(eq(computadorMonitores.monitorId, id));
    for (const u of usos) {
      await tx
        .update(computadorMonitores)
        .set({ monitorId: null, valorOriginal: principal ?? u.valor })
        .where(eq(computadorMonitores.id, u.id));
    }

    await tx.delete(bens).where(eq(bens.id, id));

    const citados = numeros.map((n) => n.numero);
    if (citados.length) {
      const restantes = await tx
        .selectDistinct({ id: bens.id, codigo: bens.codigo })
        .from(bens)
        .innerJoin(categorias, eq(categorias.id, bens.categoriaId))
        .innerJoin(bemNumeros, eq(bemNumeros.bemId, bens.id))
        .where(and(eq(categorias.tipo, "monitor"), inArray(bemNumeros.numero, citados)));
      for (const m of restantes) {
        // Computador já ligado ao monitor que ficou não precisa da segunda citação.
        const jaLigados = await tx
          .select({ computadorId: computadorMonitores.computadorId })
          .from(computadorMonitores)
          .where(eq(computadorMonitores.monitorId, m.id));
        if (usos.length && jaLigados.length) {
          await tx.delete(computadorMonitores).where(
            and(
              inArray(computadorMonitores.id, usos.map((u) => u.id)),
              inArray(computadorMonitores.computadorId, jaLigados.map((j) => j.computadorId)),
              isNull(computadorMonitores.monitorId),
            ),
          );
        }
        const pcs = await ligarMonitor(tx, m.id, citados);
        await registrarAuditoria(
          tx,
          ...pcs.map((pcId) => ({
            usuarioId: quem.usuarioId,
            entidade: "bem",
            entidadeId: pcId,
            acao: "editar",
            antes: { "Monitor ligado": bem.codigo },
            depois: { "Monitor ligado": m.codigo },
            ip: quem.ip,
          })),
        );
      }
    }

    return { codigo: bem.codigo, arquivos: fotos.flatMap((f) => [f.chave, f.chaveMiniatura]) };
  });
}
