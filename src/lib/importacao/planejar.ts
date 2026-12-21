// Transforma as linhas lidas da planilha no plano de importação: o que vai virar bem,
// setor, local e categoria. Função pura (não toca no banco), usada na prévia e na gravação.
//
// Regra principal: importar COMO ESTÁ. Nada é corrigido; o que não dá para gravar
// literalmente (ex.: "NÃO INFORMADO" num campo de local) fica anotado em `observacoes`.
import type { Conservacao, FormatoNumero, OrigemBem, StatusBem } from "@/db/schema";
import { classificarNumero, ehSemPatrimonio, normalizarTexto, separarNumeros } from "../patrimonio";
import type { BemParaPendencias } from "../pendencias";
import type { LinhaLida, NomeAba, PlanilhaLida } from "./planilha";

export type BemPlanejado = {
  /** Id provisório: "Inventário:12". */
  ref: string;
  aba: NomeAba;
  linha: number;
  dados: Record<string, string>;
  observacoes: string[];
  rotulo: string;
  descricao: string;
  categoria: string | null;
  marca: string | null;
  modelo: string | null;
  numSerie: string | null;
  origem: OrigemBem;
  conservacao: Conservacao | null;
  status: StatusBem;
  local: string | null;
  setor: string | null;
  numeros: { numero: string; tipo: "principal" | "secundario"; formato: FormatoNumero }[];
  computador: null | {
    nomeRede: string | null;
    licenca: string | null;
    guiche: string | null;
    monitores: { monitorRef: string | null; valorOriginal: string }[];
  };
};

export type PlanoImportacao = {
  bens: BemPlanejado[];
  setores: string[];
  locais: string[];
  categorias: string[];
  abas: { aba: NomeAba; bens: number }[];
  abasIgnoradas: string[];
};

const CONSERVACAO: Record<string, Conservacao> = {
  otimo: "otimo",
  bom: "bom",
  regular: "regular",
  ruim: "ruim",
  inservivel: "inservivel",
};

/** Textos que, na coluna de local, querem dizer "não sabemos onde está". */
const LOCAL_VAZIO = new Set(["nao informado", "-", "?", "sem local"]);

const vazioParaNull = (s: string | undefined) => (s && s.trim() ? s.trim() : null);

function numerosDe(texto: string, origem: OrigemBem): BemPlanejado["numeros"] {
  if (!texto || ehSemPatrimonio(texto)) return [];
  const vistos = new Set<string>();
  return separarNumeros(texto)
    .filter((n) => !vistos.has(n) && vistos.add(n))
    .map((numero, i) => ({
      numero,
      tipo: i === 0 ? "principal" : "secundario",
      formato: classificarNumero(numero, origem),
    }));
}

function base(l: LinhaLida, origem: OrigemBem) {
  return {
    ref: `${l.aba}:${l.linha}`,
    aba: l.aba,
    linha: l.linha,
    dados: { ...(l.valores as Record<string, string>) },
    observacoes: [...l.avisos],
    origem,
    marca: null,
    modelo: null,
    numSerie: null,
    conservacao: null,
    status: "ativo" as StatusBem,
    local: null,
    setor: null,
    computador: null,
  };
}

function doInventario(l: LinhaLida<"Inventário">): BemPlanejado {
  const v = l.valores;
  const b: BemPlanejado = {
    ...base(l, "procon"),
    descricao: v.descricao || "(sem descrição)",
    rotulo: "",
    categoria: vazioParaNull(v.categoria),
    numeros: numerosDe(v.patrimonio, "procon"),
  };
  if (!v.descricao) b.observacoes.push("Descrição vazia na planilha.");

  const estado = normalizarTexto(v.estado);
  if (CONSERVACAO[estado]) b.conservacao = CONSERVACAO[estado];
  else if (estado === "em manutencao") {
    b.status = "em_manutencao";
    b.observacoes.push('Estado "Em manutenção" registrado como status (conservação ficou em branco).');
  } else if (estado) b.observacoes.push(`Estado de conservação "${v.estado}" não reconhecido; ficou em branco.`);

  const local = normalizarTexto(v.localizacao);
  if (local && !LOCAL_VAZIO.has(local)) b.local = v.localizacao;
  else if (local) b.observacoes.push(`Localização "${v.localizacao}": bem ficou sem local.`);

  b.rotulo = b.local ? `${b.descricao} (${b.local})` : b.descricao;
  return b;
}

function doComputadores(l: LinhaLida<"Computadores">): BemPlanejado {
  const v = l.valores;
  const nomeRede = vazioParaNull(v.nomeRede);
  return {
    ...base(l, "procon"),
    descricao: "Computador",
    rotulo: nomeRede ?? `Computador (linha ${l.linha})`,
    categoria: "Computadores",
    setor: vazioParaNull(v.setor),
    numSerie: vazioParaNull(v.numSerie),
    numeros: numerosDe(v.patrimonio, "procon"),
    computador: {
      nomeRede,
      licenca: vazioParaNull(v.licenca),
      guiche: vazioParaNull(v.guiche),
      // Ligados aos bens depois que todas as abas forem lidas.
      monitores: v.monitor ? [{ monitorRef: null, valorOriginal: v.monitor }] : [],
    },
  };
}

function dasTelas(l: LinhaLida<"Telas Secundárias">): BemPlanejado {
  const v = l.valores;
  const setor = vazioParaNull(v.setor);
  const serie = vazioParaNull(v.numSerie);
  return {
    ...base(l, "procon"),
    descricao: "Tela secundária",
    rotulo: `Tela secundária (${[setor, serie && `série ${serie}`].filter(Boolean).join(", ") || `linha ${l.linha}`})`,
    categoria: "Monitores",
    setor,
    numSerie: serie,
    numeros: numerosDe(v.patrimonio, "procon"),
  };
}

const CATEGORIA_SEBRAE: Record<string, string> = { computador: "Computadores", monitor: "Monitores" };

function doSebrae(l: LinhaLida<"Sebrae">): BemPlanejado {
  const v = l.valores;
  const objeto = vazioParaNull(v.objeto);
  const modelo = vazioParaNull(v.modelo);
  const descricao = [objeto, modelo].filter(Boolean).join(" ") || "(sem descrição)";
  return {
    ...base(l, "sebrae"),
    descricao,
    rotulo: `${descricao} (Sebrae)`,
    categoria: objeto ? (CATEGORIA_SEBRAE[normalizarTexto(objeto)] ?? objeto) : null,
    modelo,
    numeros: numerosDe(v.patrimonio, "sebrae"),
  };
}

/** Lista sem repetições, comparando sem maiúsculas/acentos; fica a primeira grafia. */
function unicos(valores: (string | null)[]) {
  const mapa = new Map<string, string>();
  for (const v of valores) if (v && !mapa.has(v.toLowerCase())) mapa.set(v.toLowerCase(), v);
  return [...mapa.values()].sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
}

export function planejarImportacao(planilha: PlanilhaLida): PlanoImportacao {
  const { linhas } = planilha;
  const bens = [
    ...linhas["Inventário"].map(doInventario),
    ...linhas.Computadores.map(doComputadores),
    ...linhas["Telas Secundárias"].map(dasTelas),
    ...linhas.Sebrae.map(doSebrae),
  ];

  // Liga o monitor ao computador só quando o número bate com exatamente um monitor.
  const monitoresPorNumero = new Map<string, string[]>();
  for (const b of bens) {
    if (normalizarTexto(b.categoria ?? "") !== "monitores") continue;
    for (const n of b.numeros) monitoresPorNumero.set(n.numero, [...(monitoresPorNumero.get(n.numero) ?? []), b.ref]);
  }
  for (const b of bens) {
    for (const m of b.computador?.monitores ?? []) {
      const candidatos = monitoresPorNumero.get(m.valorOriginal) ?? [];
      if (candidatos.length === 1) m.monitorRef = candidatos[0];
    }
  }

  return {
    bens,
    setores: unicos(bens.map((b) => b.setor)),
    locais: unicos(bens.map((b) => b.local)),
    categorias: unicos(bens.map((b) => b.categoria)),
    abas: (Object.keys(linhas) as NomeAba[]).map((aba) => ({ aba, bens: linhas[aba].length })),
    abasIgnoradas: planilha.abasIgnoradas,
  };
}

/** Converte o plano para o formato da detecção de pendências (prévia, antes de gravar). */
export function bensDoPlanoParaPendencias(plano: PlanoImportacao): BemParaPendencias[] {
  return plano.bens.map((b) => ({
    id: b.ref,
    rotulo: b.rotulo,
    categoria: b.categoria,
    origem: b.origem,
    status: b.status,
    numSerie: b.numSerie,
    temLocal: b.local !== null,
    numeros: b.numeros,
    computador: b.computador && {
      licenca: b.computador.licenca,
      monitores: b.computador.monitores.map((m) => ({ monitorId: m.monitorRef, valorOriginal: m.valorOriginal })),
    },
  }));
}
