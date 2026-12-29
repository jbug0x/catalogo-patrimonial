// Carrega os bens do banco no formato da detecção de pendências.
import { asc, eq } from "drizzle-orm";
import type { Bd } from "@/db/conexao";
import { bemNumeros, bens, categorias, computadores, computadorMonitores, locais, setores } from "@/db/schema";
import { detectarPendencias, type BemParaPendencias, type Pendencia } from "./pendencias";
import { lerRegras } from "./regras-bd";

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

export async function bensParaPendencias(bd: Bd): Promise<(BemParaPendencias & { codigo: string; setorId: string | null; setor: string | null })[]> {
  const [linhas, numeros, monitores] = await Promise.all([
    bd
      .select({
        id: bens.id,
        descricao: bens.descricao,
        codigo: bens.codigo,
        categoria: categorias.nome,
        tipo: categorias.tipo,
        conservacao: bens.conservacao,
        setorId: bens.setorId,
        origemId: bens.origemId,
        status: bens.status,
        numSerie: bens.numSerie,
        semPatrimonio: bens.semPatrimonio,
        localId: bens.localId,
        local: locais.nome,
        setor: setores.nome,
        nomeRede: computadores.nomeRede,
        licenca: computadores.licenca,
        temMonitor: computadores.temMonitor,
        monitorMesmoPatrimonio: computadores.monitorMesmoPatrimonio,
        monitorSemPatrimonio: computadores.monitorSemPatrimonio,
      })
      .from(bens)
      .leftJoin(categorias, eq(categorias.id, bens.categoriaId))
      .leftJoin(locais, eq(locais.id, bens.localId))
      .leftJoin(setores, eq(setores.id, bens.setorId))
      .leftJoin(computadores, eq(computadores.bemId, bens.id))
      .orderBy(asc(bens.codigo)),
    bd.select({ bemId: bemNumeros.bemId, numero: bemNumeros.numero, tipo: bemNumeros.tipo }).from(bemNumeros),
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
    codigo: b.codigo,
    setorId: b.setorId,
    setor: b.setor,
    categoria: b.categoria,
    tipo: b.tipo ?? "geral",
    origemId: b.origemId,
    status: b.status,
    numSerie: b.numSerie,
    semPatrimonio: b.semPatrimonio,
    temLocal: b.localId !== null,
    temSetor: b.setorId !== null,
    temConservacao: b.conservacao !== null,
    numeros: (numerosDoBem.get(b.id) ?? []).map((n) => ({ numero: n.numero, tipo: n.tipo })),
    computador: b.tipo === "computador"
      ? {
          nomeRede: b.nomeRede,
          licenca: b.licenca,
          temMonitor: b.temMonitor,
          monitorMesmoPatrimonio: b.monitorMesmoPatrimonio ?? false,
          monitorSemPatrimonio: b.monitorSemPatrimonio ?? false,
          monitores: (monitoresDoPc.get(b.id) ?? []).map((m) => ({
            monitorId: m.monitorId,
            valorOriginal: m.valorOriginal,
          })),
        }
      : null,
  }));
}

export async function pendenciasDoBanco(bd: Bd) {
  const [lista, regras] = await Promise.all([bensParaPendencias(bd), lerRegras(bd)]);
  return detectarPendencias(lista, regras);
}

/** Pendências mais os bens citados e o índice por bem, para as telas. */
export async function painelDePendencias(bd: Bd) {
  const [lista, regras] = await Promise.all([bensParaPendencias(bd), lerRegras(bd)]);
  const pendencias = detectarPendencias(lista, regras);
  const porBem = new Map<string, Pendencia[]>();
  for (const p of pendencias) {
    for (const id of new Set(p.bemIds)) porBem.set(id, [...(porBem.get(id) ?? []), p]);
  }
  return { pendencias, porBem, bens: new Map(lista.map((b) => [b.id, b])) };
}
