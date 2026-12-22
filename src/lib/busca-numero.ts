// Consulta feita enquanto se digita um número: quem já o usa e a que computador está ligado.
import { and, desc, eq, inArray, isNull, notInArray, or, sql } from "drizzle-orm";
import type { BdOuTransacao } from "@/db/conexao";
import { bemNumeros, bens, categorias, computadores, computadorMonitores, locais, type TipoCategoria } from "@/db/schema";

type Ref = { id: string; nome: string };
export type BemComNumero = {
  id: string;
  codigo: string;
  /** O número que combinou, ou o principal quando a busca foi pelo código. */
  numero: string | null;
  descricao: string;
  tipo: TipoCategoria;
  categoria: string | null;
  local: string | null;
  /** O número (ou código) é exatamente o digitado. */
  exato: boolean;
  /** Computador cujo monitor usa o mesmo patrimônio, de propósito. */
  dividePatrimonio: boolean;
  /** Computadores a que este monitor está ligado. */
  usadoPor: Ref[];
};
export type ResultadoBusca = {
  bens: BemComNumero[];
  /** Computadores que informam este número como monitor, mas ainda sem vínculo. */
  citadoPor: Ref[];
};

const MAXIMO = 6;
export const MINIMO_DIGITADO = 3;

/** `ignorar`: o próprio bem em edição (e o computador dele), que não conta como conflito. */
export async function buscarNumero(bd: BdOuTransacao, digitado: string, ignorar: string[] = []): Promise<ResultadoBusca> {
  const q = digitado.trim().toUpperCase();
  if (q.length < MINIMO_DIGITADO) return { bens: [], citadoPor: [] };

  const numero = sql`upper(${bemNumeros.numero})`;
  const exato = sql<boolean>`(coalesce(${numero} = ${q}, false) or ${bens.codigo} = ${q})`;
  const achados = await bd
    .select({
      id: bens.id,
      codigo: bens.codigo,
      numero: bemNumeros.numero,
      descricao: bens.descricao,
      tipo: categorias.tipo,
      categoria: categorias.nome,
      local: locais.nome,
      exato,
      dividePatrimonio: computadores.monitorMesmoPatrimonio,
    })
    .from(bens)
    .leftJoin(bemNumeros, eq(bemNumeros.bemId, bens.id))
    .leftJoin(categorias, eq(categorias.id, bens.categoriaId))
    .leftJoin(locais, eq(locais.id, bens.localId))
    .leftJoin(computadores, eq(computadores.bemId, bens.id))
    .where(
      and(
        or(sql`strpos(${numero}, ${q}) > 0`, sql`strpos(${bens.codigo}, ${q}) > 0`),
        ignorar.length ? notInArray(bens.id, ignorar) : undefined,
      ),
    )
    .orderBy(desc(exato), sql`strpos(${numero}, ${q})`, bemNumeros.numero, bens.codigo)
    .limit(MAXIMO * 4);
  // Um bem com vários números aparece uma vez, pelo que combinou melhor.
  const unicos = [...new Map([...achados].reverse().map((b) => [b.id, b])).values()].reverse().slice(0, MAXIMO);

  const nomePc = sql<string>`coalesce(${computadores.nomeRede}, ${bens.codigo})`;
  const [ligados, citados] = await Promise.all([
    unicos.length
      ? bd
          .select({ monitorId: computadorMonitores.monitorId, id: bens.id, nome: nomePc })
          .from(computadorMonitores)
          .innerJoin(bens, eq(bens.id, computadorMonitores.computadorId))
          .innerJoin(computadores, eq(computadores.bemId, bens.id))
          .where(inArray(computadorMonitores.monitorId, unicos.map((b) => b.id)))
      : [],
    bd
      .selectDistinct({ id: bens.id, nome: nomePc })
      .from(computadorMonitores)
      .innerJoin(bens, eq(bens.id, computadorMonitores.computadorId))
      .innerJoin(computadores, eq(computadores.bemId, bens.id))
      .where(and(isNull(computadorMonitores.monitorId), sql`upper(${computadorMonitores.valorOriginal}) = ${q}`)),
  ]);
  const outros = (l: Ref[]) => l.filter((p) => !ignorar.includes(p.id)).map(({ id, nome }) => ({ id, nome }));

  return {
    bens: unicos.map((b) => ({
      ...b,
      tipo: b.tipo ?? "geral",
      dividePatrimonio: b.dividePatrimonio ?? false,
      usadoPor: outros(ligados.filter((l) => l.monitorId === b.id)),
    })),
    citadoPor: outros(citados),
  };
}
