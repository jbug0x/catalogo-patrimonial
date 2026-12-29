// Detecção de tabelas e mapeamento de colunas em planilhas de formatos variados.
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { esquemaImportacao, sugerirCampo, type ConfigTabela } from "@/lib/importacao/campos";
import { planejarImportacao, type Existentes } from "@/lib/importacao/planejar";
import { abrirPlanilha } from "@/lib/importacao/planilha";
import { detectarTabelas, tabelaNaLinha } from "@/lib/importacao/tabelas";
import { REGRAS } from "./apoio/regras";
import { categoriaPelaDescricao, chaveDeNome } from "@/lib/patrimonio";

type Linhas = (string | number | null)[][];
async function abrir(abas: Record<string, Linhas>, ajustar?: (wb: ExcelJS.Workbook) => void) {
  const wb = new ExcelJS.Workbook();
  for (const [nome, linhas] of Object.entries(abas)) wb.addWorksheet(nome).addRows(linhas);
  ajustar?.(wb);
  return abrirPlanilha(new Uint8Array(await wb.xlsx.writeBuffer()));
}
const area = (c: ConfigTabela) => [c.linhaCabecalho, c.linhaFim, c.colInicio, c.colFim];

describe("sugestão de campo", () => {
  it.each([
    ["Localizção", "local"],
    ["Numero de Série", "numSerie"],
    ["Nº de Patrimônio", "patrimonio"],
    ["Guiche", "guiche"],
    ["Licença Usada", "licenca"],
    ["Objeto", "descricao"],
    ["Monitor (patrimônio)", "monitor"],
    ["Total", null],
    ["", null],
  ])("%s → %s", (titulo, campo) => expect(sugerirCampo(titulo)).toBe(campo));
});

describe("detecção de tabelas", () => {
  it("pula o título mesclado acima dos cabeçalhos", async () => {
    const [g] = await abrir(
      { Lista: [["Bens 2025"], ["Patrimônio", "Descrição"], ["009901", "Mesa"], [], ["009902", "Cadeira"]] },
      (wb) => wb.getWorksheet("Lista")!.mergeCells("A1:B1"),
    );
    const [t, ...resto] = detectarTabelas(g, REGRAS.origens);
    expect(resto).toEqual([]);
    expect(area(t.config)).toEqual([2, 5, 1, 2]);
    expect(t.linhas).toBe(2); // a linha em branco no meio não corta a tabela
    expect(t.sugerida).toBe(true);
  });

  it("separa tabelas uma abaixo da outra e uma ao lado da outra", async () => {
    const [abaixo, aoLado] = await abrir({
      Abaixo: [
        ["Patrimônio", "Descrição"], ["009901", "Mesa"], [], ["Computadores"],
        ["Patrimônio", "Nome na rede"], ["009902", "PCTESTE01"],
      ],
      "Ao lado": [["Patrimônio", "Descrição", null, "Patrimônio", "Setor"], ["009903", "Mesa", null, "009904", "RH"]],
    });
    expect(detectarTabelas(abaixo, REGRAS.origens).map((t) => area(t.config))).toEqual([[1, 2, 1, 2], [5, 6, 1, 2]]);
    expect(detectarTabelas(aoLado, REGRAS.origens).map((t) => area(t.config))).toEqual([[1, 2, 1, 2], [1, 2, 4, 5]]);
  });

  it("aceita que a pessoa diga a linha dos títulos", async () => {
    const [g] = await abrir({ X: [["foo", "bar"], ["Código", "Coisa"], ["009901", "Mesa"]] });
    expect(area(tabelaNaLinha(g, 2, REGRAS.origens)!.config)).toEqual([2, 3, 1, 2]);
    expect(tabelaNaLinha(g, 3, REGRAS.origens)).toBeNull();
    expect(tabelaNaLinha(g, 99, REGRAS.origens)).toBeNull();
  });
});

describe("importar pelo mapeamento", () => {
  const abas = { Dados: [["Código", "Coisa", "Extra"], ["009901", "Notebook Dell", "azul"], ["-", "", ""]] };
  async function configurar(mudar: Partial<ConfigTabela>) {
    const grades = await abrir(abas);
    return { grades, tabela: { ...tabelaNaLinha(grades[0], 1, REGRAS.origens)!.config, ...mudar } };
  }

  it("usa as colunas escolhidas, os valores fixos e guarda a linha inteira", async () => {
    const { grades, tabela } = await configurar({
      colunas: { 1: "patrimonio", 2: "descricao" },
      fixos: { descricao: "", categoria: "", setor: "RH", local: "" },
      categoriaAutomatica: true,
    });
    const { bens } = planejarImportacao(grades, { tabelas: [tabela], pularExistentes: true }, REGRAS);
    expect(bens).toHaveLength(1); // a linha só com traço é vazia
    expect(bens[0]).toMatchObject({ descricao: "Notebook Dell", setor: "RH", categoria: "Computadores", tipo: "computador" });
    expect(bens[0].dados).toEqual({ Código: "009901", Coisa: "Notebook Dell", Extra: "azul" });
  });

  it("usa o tipo da categoria que está no cadastro", async () => {
    const { grades, tabela } = await configurar({
      colunas: { 1: "patrimonio", 2: "nomeRede" },
      fixos: { descricao: "", categoria: "Estações", setor: "", local: "" },
    });
    const existentes: Existentes = {
      numeros: new Set(), series: new Set(), monitoresPorNumero: new Map(), tipos: new Map([[chaveDeNome("Estações"), "computador"]]),
    };
    const { bens } = planejarImportacao(grades, { tabelas: [tabela], pularExistentes: true }, REGRAS, existentes);
    expect(bens[0].computador?.nomeRede).toBe("Notebook Dell");
  });

  it("recusa mapeamento sem identificação ou com campo repetido", async () => {
    const { tabela } = await configurar({ colunas: { 3: "observacao" } });
    const erro = (colunas: ConfigTabela["colunas"]) =>
      esquemaImportacao.safeParse({ tabelas: [{ ...tabela, colunas }], pularExistentes: true }).error?.issues[0].message;
    expect(erro({ 3: "observacao" })).toMatch(/diga qual coluna/);
    expect(erro({ 1: "descricao", 2: "descricao" })).toMatch(/mais de uma coluna/);
    expect(erro({ 1: "patrimonio", 2: "observacao", 3: "observacao" })).toBeUndefined();
  });
});

it("nomes que só diferem no º são o mesmo cadastro", () => {
  expect(chaveDeNome("4 andar")).toBe(chaveDeNome("4° Andar"));
  expect(chaveDeNome("4 andar")).not.toBe(chaveDeNome("5º andar"));
});

it("descobre a categoria pela descrição", () => {
  expect(categoriaPelaDescricao("Suporte de TV Articulado")).toBe("Áudio e vídeo");
  expect(categoriaPelaDescricao("Mini Rack para Switch")).toBe("Rede");
  expect(categoriaPelaDescricao("Coisa qualquer")).toBeNull();
});
