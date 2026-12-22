// Vínculo entre computadores e monitores. Nunca bloqueia: o que não dá para ligar fica
// guardado como foi digitado e aparece nas pendências.
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import type { BdOuTransacao } from "@/db/conexao";
import { bemNumeros, bens, categorias, computadores, computadorMonitores } from "@/db/schema";

/** Monitores que têm este número de patrimônio ou código interno (BEM-000123). */
async function monitoresComNumero(bd: BdOuTransacao, valor: string) {
  const achados = await bd
    .selectDistinct({ id: bens.id })
    .from(bens)
    .innerJoin(categorias, eq(categorias.id, bens.categoriaId))
    .leftJoin(bemNumeros, eq(bemNumeros.bemId, bens.id))
    .where(and(eq(categorias.tipo, "monitor"), or(eq(bemNumeros.numero, valor), eq(bens.codigo, valor.toUpperCase()))));
  return achados.map((a) => a.id);
}

/**
 * Transforma o que foi digitado em vínculos. Número com exatamente um monitor é ligado;
 * se houver mais de um, vale o que já estava ligado a este computador.
 */
export async function resolverMonitores(bd: BdOuTransacao, digitados: string[], jaLigados: string[] = []) {
  const vinculos: { monitorId: string | null; valorOriginal: string }[] = [];
  for (const valor of new Set(digitados)) {
    const ids = await monitoresComNumero(bd, valor);
    const monitorId = ids.length === 1 ? ids[0] : (ids.find((i) => jaLigados.includes(i)) ?? null);
    if (monitorId && vinculos.some((v) => v.monitorId === monitorId)) continue;
    vinculos.push({ monitorId, valorOriginal: valor });
  }
  return vinculos;
}

/**
 * Chamada depois de gravar um monitor: liga-o ao computador pedido (`para`) e aos
 * computadores que já citavam o número dele sem vínculo. Devolve os computadores ligados.
 */
export async function ligarMonitor(
  bd: BdOuTransacao,
  monitorId: string,
  numeros: string[],
  para?: { computadorId: string; vinculoId: string | null } | null,
): Promise<string[]> {
  const ligados = new Set<string>();

  if (para) {
    const [pc] = await bd
      .select({ id: bens.id })
      .from(bens)
      .innerJoin(categorias, eq(categorias.id, bens.categoriaId))
      .where(and(eq(bens.id, para.computadorId), eq(categorias.tipo, "computador")));
    if (pc) {
      await bd
        .insert(computadores)
        .values({ bemId: pc.id, temMonitor: true })
        .onConflictDoUpdate({ target: computadores.bemId, set: { temMonitor: true } });
      const preenchidos = para.vinculoId
        ? await bd
            .update(computadorMonitores)
            .set({ monitorId })
            .where(
              and(
                eq(computadorMonitores.id, para.vinculoId),
                eq(computadorMonitores.computadorId, pc.id),
                isNull(computadorMonitores.monitorId),
              ),
            )
            .returning({ id: computadorMonitores.id })
        : [];
      if (!preenchidos.length) await bd.insert(computadorMonitores).values({ computadorId: pc.id, monitorId });
      ligados.add(pc.id);
    }
  }

  for (const numero of numeros) {
    const ids = await monitoresComNumero(bd, numero);
    if (ids.length !== 1 || ids[0] !== monitorId) continue; // repetido: fica como pendência
    const linhas = await bd
      .select({ id: computadorMonitores.id, computadorId: computadorMonitores.computadorId })
      .from(computadorMonitores)
      .where(and(isNull(computadorMonitores.monitorId), eq(computadorMonitores.valorOriginal, numero)));
    // Computador que acabou de ser ligado acima não ganha um segundo vínculo com o mesmo monitor.
    const novas = linhas.filter((l) => !ligados.has(l.computadorId));
    if (!novas.length) continue;
    await bd
      .update(computadorMonitores)
      .set({ monitorId })
      .where(inArray(computadorMonitores.id, novas.map((l) => l.id)));
    novas.forEach((l) => ligados.add(l.computadorId));
  }
  return [...ligados];
}
