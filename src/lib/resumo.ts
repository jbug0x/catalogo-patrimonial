// Contas do Resumo: funções puras sobre os bens já filtrados. As mesmas alimentam os
// gráficos, a tabela e o Excel, para os três mostrarem sempre os mesmos números.
import type { Conservacao, OrigemBem, StatusBem, TipoCategoria } from "@/db/schema";
import { CONSERVACOES } from "./bens";
import { resumirPendencias, type Pendencia } from "./pendencias";

export type LinhaResumo = {
  id: string;
  codigo: string;
  numero: string | null;
  outrosNumeros: string | null;
  descricao: string;
  categoriaId: string | null;
  categoria: string | null;
  tipo: TipoCategoria | null;
  marca: string | null;
  modelo: string | null;
  numSerie: string | null;
  setorId: string | null;
  setor: string | null;
  localId: string | null;
  local: string | null;
  conservacao: Conservacao | null;
  status: StatusBem;
  origem: OrigemBem;
  observacao: string | null;
  nomeRede: string | null;
  licenca: string | null;
  guiche: string | null;
  /** null = não informado. Um monitor citado já conta como "tem". */
  temMonitor: boolean | null;
};

export const AGRUPAMENTOS = [
  { valor: "categoria", rotulo: "Categoria", vazio: "Sem categoria" },
  { valor: "setor", rotulo: "Setor", vazio: "Sem setor" },
  { valor: "local", rotulo: "Local", vazio: "Sem local" },
] as const;
export type Agrupamento = (typeof AGRUPAMENTOS)[number]["valor"];

export type Contagem = {
  total: number;
  conservacao: Record<Conservacao, number>;
  semConservacao: number;
  emManutencao: number;
  semPatrimonio: number;
  comPendencia: number;
};
/** `id` é "sem" para o que não tem o campo preenchido (o mesmo valor dos filtros de Bens). */
export type Grupo = Contagem & { id: string; nome: string };
export type GrupoComputadores = {
  id: string;
  nome: string;
  total: number;
  comMonitor: number;
  semMonitor: number;
  naoInformado: number;
  semPatrimonio: number;
};

const comparar = (a: string, b: string) => a.localeCompare(b, "pt-BR", { numeric: true });
/** Maiores primeiro; "sem ..." sempre no fim. */
const ordenar = <T extends { id: string; nome: string; total: number }>(l: T[]) =>
  l.sort((a, b) => Number(a.id === "sem") - Number(b.id === "sem") || b.total - a.total || comparar(a.nome, b.nome));

export function calcularResumo(linhas: LinhaResumo[], todasPendencias: Pendencia[]) {
  const ids = new Set(linhas.map((l) => l.id));
  const pendencias = todasPendencias.filter((p) => p.bemIds.some((id) => ids.has(id)));
  const comPendencia = new Set(pendencias.flatMap((p) => p.bemIds));
  const semPatrimonio = new Set(pendencias.filter((p) => p.tipo === "sem_patrimonio").flatMap((p) => p.bemIds));

  const contar = (l: LinhaResumo[]): Contagem => {
    const n = (f: (b: LinhaResumo) => boolean) => l.reduce((t, b) => t + (f(b) ? 1 : 0), 0);
    return {
      total: l.length,
      conservacao: Object.fromEntries(
        CONSERVACOES.map((c) => [c.valor, n((b) => b.conservacao === c.valor)]),
      ) as Record<Conservacao, number>,
      semConservacao: n((b) => b.conservacao === null),
      emManutencao: n((b) => b.status === "em_manutencao"),
      semPatrimonio: n((b) => semPatrimonio.has(b.id)),
      comPendencia: n((b) => comPendencia.has(b.id)),
    };
  };

  const separar = (l: LinhaResumo[], por: Agrupamento) => {
    const vazio = AGRUPAMENTOS.find((a) => a.valor === por)!.vazio;
    const grupos = new Map<string, { nome: string; linhas: LinhaResumo[] }>();
    for (const b of l) {
      const id = b[`${por}Id`] ?? "sem";
      const g = grupos.get(id) ?? { nome: b[por] ?? vazio, linhas: [] };
      g.linhas.push(b);
      grupos.set(id, g);
    }
    return [...grupos].map(([id, g]) => ({ id, ...g }));
  };
  const agrupar = (por: Agrupamento): Grupo[] =>
    ordenar(separar(linhas, por).map((g) => ({ id: g.id, nome: g.nome, ...contar(g.linhas) })));

  const contarPcs = (l: LinhaResumo[]) => ({
    total: l.length,
    comMonitor: l.filter((b) => b.temMonitor === true).length,
    semMonitor: l.filter((b) => b.temMonitor === false).length,
    naoInformado: l.filter((b) => b.temMonitor === null).length,
    semPatrimonio: l.filter((b) => semPatrimonio.has(b.id)).length,
  });
  const pcs = linhas.filter((b) => b.tipo === "computador");

  return {
    geral: contar(linhas),
    por: { categoria: agrupar("categoria"), setor: agrupar("setor"), local: agrupar("local") } as Record<Agrupamento, Grupo[]>,
    computadores: {
      geral: contarPcs(pcs),
      porSetor: ordenar(
        separar(pcs, "setor").map((g): GrupoComputadores => ({ id: g.id, nome: g.nome, ...contarPcs(g.linhas) })),
      ),
    },
    pendencias: { total: pendencias.length, porTipo: resumirPendencias(pendencias).sort((a, b) => b.total - a.total), lista: pendencias },
  };
}

export type Resumo = ReturnType<typeof calcularResumo>;
