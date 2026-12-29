// Transforma as tabelas escolhidas da planilha no plano de importação: o que vai virar bem,
// setor, local e categoria. Função pura (não toca no banco), usada na prévia e na gravação.
//
// Regra principal: importar COMO ESTÁ. Nada é corrigido; o que não dá para gravar
// literalmente (ex.: "NÃO INFORMADO" num campo de local) fica anotado em `observacoes`.
import type { Conservacao, StatusBem, TipoCategoria } from "@/db/schema";
import { STATUS } from "../bens";
import {
  categoriaPelaDescricao,
  chaveDeNome,
  ehSemPatrimonio,
  normalizarTexto,
  separarNumeros,
  tipoCategoriaPeloNome,
} from "../patrimonio";
import type { BemParaPendencias } from "../pendencias";
import { segueFormato, type Regras } from "../regras";
import { idTabela, letraDaColuna, type Campo, type ConfigImportacao, type ConfigTabela } from "./campos";
import { ErroPlanilha, type Grade } from "./planilha";

export type BemPlanejado = {
  /** Id provisório: "Inventário:12". */
  ref: string;
  aba: string;
  linha: number;
  /** Todas as colunas da linha, pelo título, mesmo as que não foram importadas. */
  dados: Record<string, string>;
  observacoes: string[];
  rotulo: string;
  descricao: string;
  categoria: string | null;
  /** Tipo da categoria: o que está no cadastro ou, se ela for nova, o deduzido pelo nome. */
  tipo: TipoCategoria;
  marca: string | null;
  modelo: string | null;
  numSerie: string | null;
  origemId: string;
  conservacao: Conservacao | null;
  status: StatusBem;
  local: string | null;
  setor: string | null;
  observacao: string | null;
  numeros: { numero: string; tipo: "principal" | "secundario" }[];
  computador: null | {
    nomeRede: string | null;
    licenca: string | null;
    guiche: string | null;
    /** null = a planilha não diz se tem monitor. */
    temMonitor: boolean | null;
    /** `monitorRef` aponta um bem do plano ou o id de um monitor que já está no sistema. */
    monitores: { monitorRef: string | null; valorOriginal: string }[];
  };
};

export type PlanoImportacao = {
  bens: BemPlanejado[];
  /** Linhas que já estão no sistema e ficaram de fora. */
  jaExistentes: { aba: string; linha: number; rotulo: string; numero: string }[];
  setores: string[];
  locais: string[];
  categorias: string[];
  abas: { aba: string; bens: number }[];
  /** Abas de onde nada foi importado. */
  abasIgnoradas: string[];
  tabelas: ConfigTabela[];
};

/** O que a importação precisa saber dos bens que já estão no sistema. */
export type Existentes = {
  numeros: Set<string>;
  series: Set<string>;
  monitoresPorNumero: Map<string, string[]>;
  /** Chave do nome da categoria → tipo cadastrado. */
  tipos: Map<string, TipoCategoria>;
};
const nadaExiste = (): Existentes => ({ numeros: new Set(), series: new Set(), monitoresPorNumero: new Map(), tipos: new Map() });

export function existentesDe(bens: BemParaPendencias[], categorias: { nome: string; tipo: TipoCategoria }[]): Existentes {
  const e = nadaExiste();
  for (const c of categorias) e.tipos.set(chaveDeNome(c.nome), c.tipo);
  for (const b of bens) {
    if (b.numSerie) e.series.add(b.numSerie);
    for (const { numero } of b.numeros) {
      e.numeros.add(numero);
      if (b.tipo === "monitor") e.monitoresPorNumero.set(numero, [...(e.monitoresPorNumero.get(numero) ?? []), b.id]);
    }
  }
  return e;
}

const CONSERVACAO: Record<string, Conservacao> = {
  otimo: "otimo",
  bom: "bom",
  regular: "regular",
  ruim: "ruim",
  inservivel: "inservivel",
};

/** Textos que, na coluna de local, querem dizer "não sabemos onde está". */
const LOCAL_VAZIO = new Set(["nao informado", "?", "sem local"]);

function numerosDe(principal: string, outros: string[]): BemPlanejado["numeros"] {
  const separar = (t: string) => (!t || ehSemPatrimonio(t) ? [] : separarNumeros(t));
  const doCampo = separar(principal);
  const todos = [...new Set([...doCampo, ...outros.flatMap(separar)])];
  return todos.map((numero, i) => ({
    numero,
    tipo: i === 0 && doCampo.length ? "principal" : "secundario",
  }));
}

function planejarTabela(g: Grade, t: ConfigTabela, nome: string, tipos: Existentes["tipos"], regras: Regras): BemPlanejado[] {
  const cabecalho = g.linhas.get(t.linhaCabecalho);
  const mapeadas = Object.entries(t.colunas).map(([c, campo]) => [Number(c), campo] as const);
  if (mapeadas.some(([c]) => c < t.colInicio || c > t.colFim)) {
    throw new ErroPlanilha(`Tabela "${nome}": coluna fora da tabela. Escolha o arquivo de novo.`);
  }
  // Títulos repetidos ou vazios ganham a letra da coluna, para nenhum valor original se perder.
  const titulos = new Map<number, string>();
  const tituloDe = (c: number) => {
    if (!titulos.has(c)) {
      const base = cabecalho?.get(c)?.texto || `Coluna ${letraDaColuna(c)}`;
      titulos.set(c, [...titulos.values()].includes(base) ? `${base} (${letraDaColuna(c)})` : base);
    }
    return titulos.get(c)!;
  };
  for (let c = t.colInicio; c <= t.colFim; c++) if (cabecalho?.has(c)) tituloDe(c);

  // Número que segue um formato com prefixo não perdeu zeros à esquerda.
  const comPrefixo = (n: string) => regras.formatos.some((f) => /^[^0]/.test(f.prefixo) && segueFormato(n, f));

  const planejados: BemPlanejado[] = [];
  for (const [linha, celulas] of g.linhas) {
    if (linha <= t.linhaCabecalho || linha > t.linhaFim) continue;
    // Um traço sozinho é o jeito da planilha dizer "não tem".
    const texto = (c: number) => {
      const v = celulas.get(c)?.texto ?? "";
      return /^[-–—]+$/.test(v) ? "" : v;
    };
    const de = (campo: Campo) => mapeadas.filter(([, x]) => x === campo).map(([c]) => c);
    const v = (campo: Campo) => de(campo).map(texto).find(Boolean) ?? "";
    if (mapeadas.every(([c]) => !texto(c))) continue; // linha vazia

    const observacoes: string[] = [];
    if (de("patrimonio").some((c) => celulas.get(c)?.numerico && !comPrefixo(texto(c)))) {
      observacoes.push("O patrimônio estava gravado como número no Excel; zeros à esquerda podem ter se perdido.");
    }
    const ou = (campo: "descricao" | "categoria" | "setor" | "local") => (de(campo).length ? v(campo) : t.fixos[campo]);

    const nomeRede = v("nomeRede") || null;
    const descricao = ou("descricao") || "(sem descrição)";
    if (!ou("descricao")) observacoes.push("Sem descrição na planilha.");
    let categoria = ou("categoria") || null;
    if (!categoria && t.categoriaAutomatica && !de("categoria").length) categoria = categoriaPelaDescricao(descricao);

    let conservacao: Conservacao | null = null;
    let status: StatusBem = "ativo";
    const situacao = normalizarTexto(v("status"));
    const achado = STATUS.find((s) => normalizarTexto(s.rotulo) === situacao || s.valor === situacao);
    if (achado) status = achado.valor;
    else if (situacao) observacoes.push(`Status "${v("status")}" não reconhecido; ficou como Ativo.`);

    const estado = normalizarTexto(v("conservacao"));
    if (CONSERVACAO[estado]) conservacao = CONSERVACAO[estado];
    else if (estado === "em manutencao") {
      status = "em_manutencao";
      observacoes.push('Estado "Em manutenção" registrado como status (conservação ficou em branco).');
    } else if (estado) observacoes.push(`Estado de conservação "${v("conservacao")}" não reconhecido; ficou em branco.`);

    let local: string | null = ou("local") || null;
    if (local && LOCAL_VAZIO.has(normalizarTexto(local))) {
      observacoes.push(`Localização "${local}": bem ficou sem local.`);
      local = null;
    }
    const setor = ou("setor") || null;
    const numSerie = v("numSerie") || null;
    const numeros = numerosDe(v("patrimonio"), de("outrosNumeros").map(texto));
    const monitor = v("monitor");
    const temDadosDePc = nomeRede || v("licenca") || v("guiche") || monitor;
    const tipo = (categoria && tipos.get(chaveDeNome(categoria))) || tipoCategoriaPeloNome(categoria);
    const ehPc = tipo === "computador";
    if (temDadosDePc && !ehPc) {
      observacoes.push("Nome na rede, licença, guichê e monitor só são guardados em bens de uma categoria de computador.");
    }

    const onde = [local ?? setor, !numeros.length && !nomeRede && numSerie && `série ${numSerie}`].filter(Boolean).join(", ");
    const colunasDaLinha = [...new Set([...titulos.keys(), ...celulas.keys()])].filter((c) => c >= t.colInicio && c <= t.colFim);
    planejados.push({
      ref: `${nome}:${linha}`,
      aba: nome,
      linha,
      dados: Object.fromEntries(colunasDaLinha.sort((a, b) => a - b).map((c) => [tituloDe(c), celulas.get(c)?.texto ?? ""])),
      observacoes,
      rotulo: nomeRede ?? (onde ? `${descricao} (${onde})` : descricao),
      descricao,
      categoria,
      tipo,
      marca: v("marca") || null,
      modelo: v("modelo") || null,
      numSerie,
      origemId: t.origemId,
      conservacao,
      status,
      local,
      setor,
      observacao:
        de("observacao").length > 1
          ? de("observacao").filter(texto).map((c) => `${tituloDe(c)}: ${texto(c)}`).join("\n") || null
          : v("observacao") || null,
      numeros,
      computador: ehPc
        ? {
            nomeRede,
            licenca: v("licenca") || null,
            guiche: v("guiche") || null,
            temMonitor: monitor ? true : null,
            // Ligados aos bens depois que todas as tabelas forem lidas.
            monitores: monitor ? [{ monitorRef: null, valorOriginal: monitor }] : [],
          }
        : null,
    });
  }
  return planejados;
}

/** Lista sem repetições, com a mesma comparação usada para reaproveitar os cadastros. */
function unicos(valores: (string | null)[]) {
  const mapa = new Map<string, string>();
  for (const v of valores) if (v && !mapa.has(chaveDeNome(v))) mapa.set(chaveDeNome(v), v);
  return [...mapa.values()].sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
}

export function planejarImportacao(
  grades: Grade[],
  { tabelas, pularExistentes }: ConfigImportacao,
  regras: Regras,
  existentes: Existentes = nadaExiste(),
): PlanoImportacao {
  const abas: PlanoImportacao["abas"] = [];
  const jaExistentes: PlanoImportacao["jaExistentes"] = [];
  const bens: BemPlanejado[] = [];
  const vistas = new Set<string>();

  for (const t of tabelas) {
    const g = grades.find((x) => x.aba === t.aba);
    if (!g) throw new ErroPlanilha(`A planilha não tem a aba "${t.aba}".`);
    const nome = tabelas.filter((o) => o.aba === t.aba).length > 1 ? idTabela(t) : t.aba;
    if (vistas.has(idTabela(t))) throw new ErroPlanilha(`A tabela "${nome}" foi escolhida duas vezes.`);
    vistas.add(idTabela(t));
    if (!regras.origens.some((o) => o.id === t.origemId)) throw new ErroPlanilha(`Tabela "${nome}": a origem escolhida não existe mais.`);

    const lidos = planejarTabela(g, t, nome, existentes.tipos, regras);
    const novos = lidos.filter((b) => {
      const numero = b.numeros.find((n) => n.tipo === "principal")?.numero;
      const existe = numero ? existentes.numeros.has(numero) : b.numSerie !== null && existentes.series.has(b.numSerie);
      if (!pularExistentes || !existe) return true;
      jaExistentes.push({ aba: b.aba, linha: b.linha, rotulo: b.rotulo, numero: numero ?? `série ${b.numSerie}` });
      return false;
    });
    abas.push({ aba: nome, bens: novos.length });
    bens.push(...novos);
  }

  // Liga o monitor ao computador só quando o número bate com exatamente um monitor,
  // contando os da planilha e os que já estão no sistema.
  const monitoresPorNumero = new Map(existentes.monitoresPorNumero);
  for (const b of bens) {
    if (b.tipo !== "monitor") continue;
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
    jaExistentes,
    setores: unicos(bens.map((b) => b.setor)),
    locais: unicos(bens.map((b) => b.local)),
    categorias: unicos(bens.map((b) => b.categoria)),
    abas,
    abasIgnoradas: grades.map((g) => g.aba).filter((a) => !tabelas.some((t) => t.aba === a)),
    tabelas,
  };
}

/** Converte o plano para o formato da detecção de pendências (prévia, antes de gravar). */
export function bensDoPlanoParaPendencias(plano: PlanoImportacao): BemParaPendencias[] {
  return plano.bens.map((b) => ({
    id: b.ref,
    rotulo: b.rotulo,
    categoria: b.categoria,
    tipo: b.tipo,
    origemId: b.origemId,
    status: b.status,
    numSerie: b.numSerie,
    // Mesmo escrito "SEM PATRIMÔNIO", fica para alguém conferir e marcar.
    semPatrimonio: false,
    temLocal: b.local !== null,
    temSetor: b.setor !== null,
    temConservacao: b.conservacao !== null,
    numeros: b.numeros,
    computador: b.computador && {
      nomeRede: b.computador.nomeRede,
      licenca: b.computador.licenca,
      temMonitor: b.computador.temMonitor,
      monitorMesmoPatrimonio: false,
      monitorSemPatrimonio: false,
      monitores: b.computador.monitores.map((m) => ({ monitorId: m.monitorRef, valorOriginal: m.valorOriginal })),
    },
  }));
}
