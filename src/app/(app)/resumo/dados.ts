import "server-only";
import { db } from "@/db";
import { CONSERVACOES, ORIGENS, STATUS } from "@/lib/bens";
import { lerFiltros, linhasDoResumo, opcoesDeCadastro } from "@/lib/consultas-bens";
import { pendenciasDoBanco } from "@/lib/pendencias-bd";
import { calcularResumo } from "@/lib/resumo";

/** Lê os filtros da URL e faz as contas. Usado pela tela e pelo Excel. */
export async function carregarResumo(sp: Record<string, string | string[] | undefined>) {
  // Busca por texto e "só com pendência" são da lista de bens; aqui não há campo para eles.
  const { filtros, parametros } = lerFiltros({ ...sp, q: undefined, pendentes: undefined });
  const [linhas, pendencias, opcoes] = await Promise.all([linhasDoResumo(filtros), pendenciasDoBanco(db), opcoesDeCadastro(false)]);

  const nome = (l: { id: string; nome: string }[], id: string) =>
    id === "sem" ? "não informado" : (l.find((x) => x.id === id)?.nome ?? "?");
  const rotulo = (l: { valor: string; rotulo: string }[], v: string) =>
    v === "sem" ? "não informada" : (l.find((x) => x.valor === v)?.rotulo ?? "?");
  const filtrosTexto = [
    parametros.categoria && `Categoria: ${nome(opcoes.categorias, parametros.categoria)}`,
    parametros.local && `Local: ${nome(opcoes.locais, parametros.local)}`,
    parametros.setor && `Setor: ${nome(opcoes.setores, parametros.setor)}`,
    parametros.status && `Status: ${rotulo(STATUS, parametros.status)}`,
    parametros.origem && `Origem: ${rotulo(ORIGENS, parametros.origem)}`,
    parametros.conservacao && `Conservação: ${rotulo(CONSERVACOES, parametros.conservacao)}`,
  ].filter((x): x is string => Boolean(x));

  return { linhas, resumo: calcularResumo(linhas, pendencias), parametros, opcoes, filtrosTexto };
}
