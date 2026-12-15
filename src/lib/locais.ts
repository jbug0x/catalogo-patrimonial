import "server-only";
import { asc, eq, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { salas, setores } from "@/db/schema";

export type OpcaoSetor = { id: string; nome: string; salas: { id: string; nome: string }[] };

/**
 * Setores e salas ativos, para os menus do cadastro de item.
 * `incluirSalaId` garante que a sala atual de um item apareça mesmo se foi desativada.
 */
export async function opcoesDeLocal(incluirSalaId?: string): Promise<OpcaoSetor[]> {
  const ativa = sql`${salas.ativo} and ${setores.ativo}`;
  const linhas = await db
    .select({ setorId: setores.id, setor: setores.nome, salaId: salas.id, sala: salas.nome })
    .from(salas)
    .innerJoin(setores, eq(setores.id, salas.setorId))
    .where(incluirSalaId ? or(ativa, eq(salas.id, incluirSalaId)) : ativa)
    .orderBy(asc(sql`lower(${setores.nome})`), asc(sql`lower(${salas.nome})`));

  const mapa = new Map<string, OpcaoSetor>();
  for (const l of linhas) {
    const setor = mapa.get(l.setorId) ?? { id: l.setorId, nome: l.setor, salas: [] };
    setor.salas.push({ id: l.salaId, nome: l.sala });
    mapa.set(l.setorId, setor);
  }
  return [...mapa.values()];
}
