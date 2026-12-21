// Carrega os bens do banco no formato da detecção de pendências.
import { eq } from "drizzle-orm";
import type { Bd } from "@/db/conexao";
import { bemNumeros, bens, categorias, computadores, computadorMonitores, locais, setores } from "@/db/schema";
import { detectarPendencias, type BemParaPendencias } from "./pendencias";

/** Nome curto do bem nas listas: o nome na rede, ou a descrição com onde ele está. */
export function rotuloDoBem(b: {
  descricao: string;
  nomeRede?: string | null;
  local?: string | null;
  setor?: string | null;
}) {
  if (b.nomeRede) return b.nomeRede;
  const onde = b.local ?? b.setor;
  return onde ? `${b.descricao} (${onde})` : b.descricao;
}

export async function bensParaPendencias(bd: Bd): Promise<BemParaPendencias[]> {
  const [linhas, numeros, monitores] = await Promise.all([
    bd
      .select({
        id: bens.id,
        descricao: bens.descricao,
        categoria: categorias.nome,
        origem: bens.origem,
        status: bens.status,
        numSerie: bens.numSerie,
        localId: bens.localId,
        local: locais.nome,
        setor: setores.nome,
        ehComputador: computadores.bemId,
        nomeRede: computadores.nomeRede,
        licenca: computadores.licenca,
      })
      .from(bens)
      .leftJoin(categorias, eq(categorias.id, bens.categoriaId))
      .leftJoin(locais, eq(locais.id, bens.localId))
      .leftJoin(setores, eq(setores.id, bens.setorId))
      .leftJoin(computadores, eq(computadores.bemId, bens.id)),
    bd.select({ bemId: bemNumeros.bemId, numero: bemNumeros.numero, formato: bemNumeros.formato }).from(bemNumeros),
    bd
      .select({
        computadorId: computadorMonitores.computadorId,
        monitorId: computadorMonitores.monitorId,
        valorOriginal: computadorMonitores.valorOriginal,
      })
      .from(computadorMonitores),
  ]);

  const agrupar = <T extends Record<K, string>, K extends keyof T>(lista: T[], chave: K) => {
    const m = new Map<string, T[]>();
    for (const x of lista) m.set(x[chave], [...(m.get(x[chave]) ?? []), x]);
    return m;
  };
  const numerosDoBem = agrupar(numeros, "bemId");
  const monitoresDoPc = agrupar(monitores, "computadorId");

  return linhas.map((b) => ({
    id: b.id,
    rotulo: rotuloDoBem(b),
    categoria: b.categoria,
    origem: b.origem,
    status: b.status,
    numSerie: b.numSerie,
    temLocal: b.localId !== null,
    numeros: (numerosDoBem.get(b.id) ?? []).map((n) => ({ numero: n.numero, formato: n.formato })),
    computador: b.ehComputador
      ? {
          licenca: b.licenca,
          monitores: (monitoresDoPc.get(b.id) ?? []).map((m) => ({
            monitorId: m.monitorId,
            valorOriginal: m.valorOriginal,
          })),
        }
      : null,
  }));
}

export async function pendenciasDoBanco(bd: Bd) {
  return detectarPendencias(await bensParaPendencias(bd));
}
