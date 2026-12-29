// Encontra as tabelas de cada aba (pode haver várias, uma abaixo ou ao lado da outra) e
// sugere o que é cada coluna. Tudo é só sugestão: a pessoa confere e muda no painel.
import { normalizarTexto } from "../patrimonio";
import { CAMPOS_MULTIPLOS, idTabela, letraDaColuna, sugerirCampo, type Campo, type ConfigTabela } from "./campos";
import { origemPadrao, type Origem } from "../regras";
import type { Grade } from "./planilha";

export type ColunaDetectada = { indice: number; letra: string; titulo: string; preenchidas: number };
export type TabelaDetectada = {
  id: string;
  aba: string;
  colunas: ColunaDetectada[];
  /** Linhas com algum dado. */
  linhas: number;
  amostra: { linha: number; valores: Record<string, string> }[];
  /** Parece lista de bens (e não um resumo): já vem marcada. */
  sugerida: boolean;
  config: ConfigTabela;
};

const TAMANHO_AMOSTRA = 8;
type Area = Pick<ConfigTabela, "linhaCabecalho" | "linhaFim" | "colInicio" | "colFim">;

/** Quantas células preenchidas a linha tem entre as duas colunas. */
const preenchidas = (g: Grade, linha: number, ini: number, fim: number) =>
  [...(g.linhas.get(linha)?.keys() ?? [])].filter((c) => c >= ini && c <= fim).length;

/** Origem citada no nome da aba: "Sala 2 - Cedidos" acha "Cedidos (convênio)". */
function origemPeloNome(aba: string, origens: Origem[]) {
  const palavras = (t: string) => ` ${normalizarTexto(t).replace(/[^a-z0-9]+/g, " ").trim()} `;
  return origens.find((o) => {
    const nome = palavras(o.nome.replace(/\(.*?\)/g, ""));
    return o.ativo && nome.trim() && palavras(aba).includes(nome);
  });
}

function montar(g: Grade, area: Area, origens: Origem[]): TabelaDetectada {
  const cabecalho = g.linhas.get(area.linhaCabecalho);
  const dados = [...g.linhas].filter(
    ([n]) => n > area.linhaCabecalho && n <= area.linhaFim && preenchidas(g, n, area.colInicio, area.colFim),
  );
  const colunas: ColunaDetectada[] = [];
  for (let c = area.colInicio; c <= area.colFim; c++) {
    const cheias = dados.filter(([, l]) => l.has(c)).length;
    const titulo = cabecalho?.get(c)?.texto ?? "";
    if (titulo || cheias) colunas.push({ indice: c, letra: letraDaColuna(c), titulo, preenchidas: cheias });
  }

  const mapa: Record<string, Campo> = {};
  for (const c of colunas) {
    const campo = sugerirCampo(c.titulo);
    if (campo && (CAMPOS_MULTIPLOS.includes(campo) || !Object.values(mapa).includes(campo))) mapa[c.indice] = campo;
  }
  const tem = (campo: Campo) => Object.values(mapa).includes(campo);
  const aba = normalizarTexto(g.aba);
  const deComputadores = tem("nomeRede") || (!tem("descricao") && /computador/.test(aba));
  const deTelas = !deComputadores && !tem("descricao") && /tela|monitor/.test(aba);

  const config: ConfigTabela = {
    aba: g.aba,
    ...area,
    colunas: mapa,
    fixos: {
      descricao: tem("descricao") ? "" : deComputadores ? "Computador" : deTelas ? "Tela secundária" : "",
      categoria: tem("categoria") ? "" : deComputadores ? "Computadores" : deTelas ? "Monitores" : "",
      setor: "",
      local: "",
    },
    categoriaAutomatica: !tem("categoria") && !deComputadores && !deTelas,
    origemId: (origemPeloNome(aba, origens) ?? origemPadrao(origens)).id,
  };
  const ehRelatorio = /resumo|pendencia|relatorio/.test(aba) || colunas.some((c) => normalizarTexto(c.titulo) === "problema");
  return {
    id: idTabela(config),
    aba: g.aba,
    colunas,
    linhas: dados.length,
    amostra: dados.slice(0, TAMANHO_AMOSTRA).map(([linha, l]) => ({
      linha,
      valores: Object.fromEntries(colunas.map((c) => [c.indice, l.get(c.indice)?.texto ?? ""])),
    })),
    sugerida: !g.oculta && !ehRelatorio && dados.length > 0 && (tem("patrimonio") || tem("numSerie")),
    config,
  };
}

const ultimaLinha = (g: Grade) => Math.max(0, ...g.linhas.keys());

/** Alarga o cabeçalho para colunas vizinhas sem título, mas com dados embaixo. */
function alargar(g: Grade, linha: number, ini: number, fim: number) {
  const temDados = (c: number) => [...g.linhas].some(([n, l]) => n > linha && l.has(c));
  while (temDados(fim + 1)) fim++;
  while (ini > 1 && temDados(ini - 1)) ini--;
  return [ini, fim];
}

export function detectarTabelas(g: Grade, origens: Origem[]): TabelaDetectada[] {
  const cabecalhos: { linha: number; ini: number; fim: number }[] = [];
  for (const [linha, celulas] of g.linhas) {
    // Grupos de títulos vizinhos. Um título em branco no meio não separa, se a coluna tem dados.
    const grupos: number[][] = [];
    for (const c of [...celulas.keys()].sort((a, b) => a - b)) {
      const atual = grupos.at(-1);
      const meio = atual ? Array.from({ length: c - atual.at(-1)! - 1 }, (_, i) => atual.at(-1)! + 1 + i) : [];
      const continuo = atual && meio.every((m) => [...g.linhas].some(([n, l]) => n > linha && l.has(m)));
      if (continuo) atual.push(c);
      else grupos.push([c]);
    }
    for (const grupo of grupos) {
      if (grupo.some((c) => celulas.get(c)!.numerico)) continue;
      const campos = new Set(grupo.map((c) => sugerirCampo(celulas.get(c)!.texto)).filter(Boolean));
      if (campos.size >= 2) cabecalhos.push({ linha, ini: grupo[0], fim: grupo.at(-1)! });
    }
  }

  // Nenhum título conhecido: oferece a aba inteira, a partir da primeira linha com duas colunas.
  if (!cabecalhos.length) {
    const primeira = [...g.linhas].find(([, l]) => l.size >= 2);
    return primeira ? [tabelaNaLinha(g, primeira[0], origens)!] : [];
  }

  return cabecalhos.map((h) => {
    const vizinhas = cabecalhos.filter((o) => o !== h && o.linha <= h.linha);
    let [ini, fim] = [h.ini, h.fim];
    // Só alarga quando a tabela está sozinha na largura: ao lado de outra, o limite é o título.
    if (cabecalhos.every((o) => o === h || (o.ini <= h.fim && o.fim >= h.ini)) && !vizinhas.length) {
      [ini, fim] = alargar(g, h.linha, ini, fim);
    }
    const proxima = cabecalhos.find((o) => o.linha > h.linha && o.ini <= fim && o.fim >= ini);
    let linhaFim = proxima ? proxima.linha - 1 : ultimaLinha(g);
    // O título solto da próxima tabela ("Patrimônios 2024") não é um bem desta.
    if (proxima) while (linhaFim > h.linha && preenchidas(g, linhaFim, ini, fim) <= 1) linhaFim--;
    return montar(g, { linhaCabecalho: h.linha, linhaFim, colInicio: ini, colFim: fim }, origens);
  });
}

/** Trata a aba como uma tabela só, com os títulos na linha dita pela pessoa. */
export function tabelaNaLinha(g: Grade, linha: number, origens: Origem[]): TabelaDetectada | null {
  const fim = ultimaLinha(g);
  if (linha >= fim) return null;
  const colunas = [...g.linhas].filter(([n]) => n >= linha).flatMap(([, l]) => [...l.keys()]);
  if (!colunas.length) return null;
  const min = colunas.reduce((a, b) => Math.min(a, b));
  const max = colunas.reduce((a, b) => Math.max(a, b));
  return montar(g, { linhaCabecalho: linha, linhaFim: fim, colInicio: min, colFim: max }, origens);
}
