// Contas do painel do Início: puras, sobre a mesma lista usada pelas pendências.
import type { StatusBem, TipoCategoria } from "@/db/schema";

export type BemDoInicio = { id: string; status: StatusBem; categoria: string | null; tipo: TipoCategoria; setorId: string | null; setor: string | null };

export type LinhaSetor = { id: string | null; nome: string; bens: number; computadores: number; comPendencia: number };

/** Os maiores setores; os que não couberem viram uma linha só. "Sem setor" fica sempre à vista. */
export function porSetor(bens: BemDoInicio[], temPendencia: (id: string) => boolean, maximo = 8) {
  const mapa = new Map<string | null, LinhaSetor>();
  for (const b of bens) {
    const linha = mapa.get(b.setorId) ?? { id: b.setorId, nome: b.setor ?? "Sem setor", bens: 0, computadores: 0, comPendencia: 0 };
    linha.bens++;
    if (b.tipo === "computador") linha.computadores++;
    if (temPendencia(b.id)) linha.comPendencia++;
    mapa.set(b.setorId, linha);
  }
  const semSetor = mapa.get(null);
  const setores = [...mapa.values()].filter((l) => l.id !== null).sort((a, b) => b.bens - a.bens || a.nome.localeCompare(b.nome, "pt-BR"));
  const cabem = maximo - (semSetor ? 1 : 0);
  const linhas = setores.length > cabem ? setores.slice(0, cabem - 1) : setores;
  const resto = setores.slice(linhas.length);
  const soma = (campo: "bens" | "computadores" | "comPendencia") => resto.reduce((s, l) => s + l[campo], 0);
  return {
    total: setores.length,
    linhas,
    outros: resto.length ? { quantos: resto.length, bens: soma("bens"), computadores: soma("computadores"), comPendencia: soma("comPendencia") } : null,
    semSetor: semSetor ?? null,
  };
}

const MAX_MARCAS = 600;

/** Quantos bens cada marca do quadro vale: 1 enquanto couber, depois 2, 5, 10, 20… */
export function bensPorMarca(total: number) {
  for (let base = 1; ; base *= 10) for (const n of [1, 2, 5]) if (total / (n * base) <= MAX_MARCAS) return n * base;
}

export const SEMANAS = 12;
const SEMANA_MS = 7 * 24 * 60 * 60 * 1000;

/** Quantas datas caem em cada uma das últimas semanas; a última posição são os 7 dias até agora. */
export function porSemana(datas: Date[], agora: Date) {
  const conta = Array<number>(SEMANAS).fill(0);
  for (const d of datas) {
    const atras = Math.floor((agora.getTime() - d.getTime()) / SEMANA_MS);
    if (atras >= 0 && atras < SEMANAS) conta[SEMANAS - 1 - atras]++;
  }
  return conta;
}

export const inicioDasSemanas = (agora: Date) => new Date(agora.getTime() - SEMANAS * SEMANA_MS);
