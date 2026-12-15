import { z } from "zod";
import type { EstadoItem } from "@/db/schema";
import { ESTADOS } from "./itens";

export type FiltrosItens = {
  busca?: string;
  setorId?: string;
  salaId?: string;
  estado?: EstadoItem;
};

/** Valores crus dos filtros na URL (?q, ?local, ?estado), já limpos. */
export type ParametrosFiltro = { q: string; local: string; estado: EstadoItem | undefined };

type Entrada = URLSearchParams | Record<string, string | string[] | undefined>;

function ler(entrada: Entrada, chave: string) {
  const v = entrada instanceof URLSearchParams ? entrada.get(chave) : entrada[chave];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

/** Lê os filtros da URL. Usado pela listagem e pelo relatório, para darem o mesmo resultado. */
export function lerFiltros(entrada: Entrada): { filtros: FiltrosItens; parametros: ParametrosFiltro } {
  const q = ler(entrada, "q").trim().slice(0, 100);
  const local = ler(entrada, "local"); // "setor:<id>" ou "sala:<id>"
  const estado = ESTADOS.find((e) => e.valor === ler(entrada, "estado"))?.valor;

  const [tipo, id] = local.split(":");
  const idValido = z.uuid().safeParse(id).success;
  const localValido = idValido && (tipo === "setor" || tipo === "sala") ? local : "";

  return {
    filtros: {
      busca: q || undefined,
      estado,
      setorId: localValido && tipo === "setor" ? id : undefined,
      salaId: localValido && tipo === "sala" ? id : undefined,
    },
    parametros: { q, local: localValido, estado },
  };
}

/** Monta a query string dos filtros (sem "?"). */
export function queryDosFiltros(p: ParametrosFiltro, extra: Record<string, string> = {}) {
  const q = new URLSearchParams();
  if (p.q) q.set("q", p.q);
  if (p.local) q.set("local", p.local);
  if (p.estado) q.set("estado", p.estado);
  for (const [k, v] of Object.entries(extra)) q.set(k, v);
  return q.toString();
}
