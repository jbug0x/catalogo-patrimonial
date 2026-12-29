// Excel do Resumo: as mesmas contas da tela, mais as pendências e a lista de bens.
import ExcelJS from "exceljs";
import { APARENCIA_PADRAO, tituloDoSistema, type Aparencia } from "./aparencia";
import { CONSERVACOES, formatarData, rotuloConservacao, rotuloOrigem, rotuloStatus } from "./bens";
import { corLegivel } from "./cores";
import { TIPOS_PENDENCIA } from "./pendencias";
import { AGRUPAMENTOS, type Contagem, type LinhaResumo, type Resumo } from "./resumo";

type Celula = string | number | null;
type Coluna = { titulo: string; largura: number; texto?: boolean };

const CINZA = "FFEEF4FC";

/** Montagem das tabelas, com o cabeçalho na cor principal da instituição. */
function criarTabelas(corPrincipal: string) {
  const corCabecalho = `FF${corLegivel(corPrincipal).slice(1).toUpperCase()}`;

  function tabela(aba: ExcelJS.Worksheet, colunas: Coluna[], linhas: Celula[][], total?: Celula[]) {
    const inicio = aba.rowCount + 1;
    const cab = aba.addRow(colunas.map((c) => c.titulo));
    cab.eachCell((c) => {
      c.font = { bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: corCabecalho } };
      c.alignment = { vertical: "middle", wrapText: true };
    });
    for (const l of linhas) aba.addRow(l);
    if (total) {
      aba.addRow(total).eachCell((c) => {
        c.font = { bold: true };
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: CINZA } };
      });
    }
    colunas.forEach((c, i) => {
      const col = aba.getColumn(i + 1);
      col.width = Math.max(col.width ?? 0, c.largura);
      // Patrimônio e série são sempre texto: o Excel não pode tirar zeros nem arredondar.
      if (c.texto) for (let r = inicio + 1; r <= aba.rowCount; r++) aba.getCell(r, i + 1).numFmt = "@";
    });
    return inicio;
  }

  /** Aba com uma só tabela: cabeçalho congelado e com filtro. */
  function abaTabela(livro: ExcelJS.Workbook, nome: string, colunas: Coluna[], linhas: Celula[][], total?: Celula[]) {
    const aba = livro.addWorksheet(nome, { views: [{ state: "frozen", ySplit: 1 }] });
    tabela(aba, colunas, linhas, total);
    // O total fica fora do filtro, para não ser ordenado junto.
    aba.autoFilter = { from: { row: 1, column: 1 }, to: { row: linhas.length + 1, column: colunas.length } };
  }

  return { tabela, abaTabela };
}

const COLUNAS_CONTAGEM: Coluna[] = [
  "Total",
  ...CONSERVACOES.map((c) => c.rotulo),
  "Conservação não informada",
  "Em manutenção",
  "Sem patrimônio",
  "Com pendência",
].map((titulo) => ({ titulo, largura: 14 }));

const valores = (c: Contagem) => [
  c.total,
  ...CONSERVACOES.map((x) => c.conservacao[x.valor]),
  c.semConservacao,
  c.emManutencao,
  c.semPatrimonio,
  c.comPendencia,
];

export async function gerarExcelResumo(
  resumo: Resumo,
  linhas: LinhaResumo[],
  filtros: string[],
  aparencia: Pick<Aparencia, "nomeSistema" | "unidade" | "corPrincipal"> = APARENCIA_PADRAO,
  agora = new Date(),
) {
  const { tabela, abaTabela } = criarTabelas(aparencia.corPrincipal);
  const livro = new ExcelJS.Workbook();
  livro.created = agora;
  const porId = new Map(linhas.map((l) => [l.id, l]));

  const capa = livro.addWorksheet("Resumo");
  capa.addRow([`${tituloDoSistema(aparencia)}: resumo`]).font = { bold: true, size: 14 };
  capa.addRow([`Gerado em ${formatarData(agora)}`]);
  capa.addRow([`Filtros: ${filtros.length ? filtros.join(" · ") : "nenhum (todos os bens)"}`]);
  capa.addRow([]);
  const g = resumo.geral;
  tabela(capa, [{ titulo: "Situação", largura: 44 }, { titulo: "Bens", largura: 14 }], [
    ["Total de bens", g.total],
    ["Com pendência", g.comPendencia],
    ["Sem patrimônio", g.semPatrimonio],
    ["Em manutenção", g.emManutencao],
  ]);
  capa.addRow([]);
  tabela(
    capa,
    [{ titulo: "Estado de conservação", largura: 44 }, { titulo: "Bens", largura: 14 }],
    [...CONSERVACOES.map((c): Celula[] => [c.rotulo, g.conservacao[c.valor]]), ["Não informado", g.semConservacao]],
    ["Total", g.total],
  );
  capa.addRow([]);
  tabela(
    capa,
    [{ titulo: "Pendência", largura: 44 }, { titulo: "Quantidade", largura: 14 }],
    resumo.pendencias.porTipo.map((p) => [p.rotulo, p.total]),
    ["Total", resumo.pendencias.total],
  );

  for (const a of AGRUPAMENTOS) {
    abaTabela(
      livro,
      `Por ${a.rotulo.toLowerCase()}`,
      [{ titulo: a.rotulo, largura: 30 }, ...COLUNAS_CONTAGEM],
      resumo.por[a.valor].map((x) => [x.nome, ...valores(x)]),
      ["Total", ...valores(g)],
    );
  }

  const pc = (x: Resumo["computadores"]["geral"]) => [x.total, x.comMonitor, x.semMonitor, x.naoInformado, x.semPatrimonio];
  abaTabela(
    livro,
    "Computadores por setor",
    [
      { titulo: "Setor", largura: 30 },
      ...["Computadores", "Com monitor secundário", "Sem monitor secundário", "Monitor não informado", "Sem patrimônio"].map(
        (titulo) => ({ titulo, largura: 16 }),
      ),
    ],
    resumo.computadores.porSetor.map((x) => [x.nome, ...pc(x)]),
    ["Total", ...pc(resumo.computadores.geral)],
  );

  abaTabela(
    livro,
    "Pendências",
    [
      { titulo: "Tipo", largura: 40 },
      { titulo: "Código", largura: 14 },
      { titulo: "Patrimônio", largura: 20, texto: true },
      { titulo: "O que falta ou está em conflito", largura: 80 },
      { titulo: "Sugestão", largura: 40 },
    ],
    resumo.pendencias.lista.map((p) => {
      const b = p.bemIds.map((id) => porId.get(id)).find(Boolean);
      return [TIPOS_PENDENCIA[p.tipo], b?.codigo ?? null, b?.numero ?? null, p.descricao, p.sugestao ?? null];
    }),
  );

  abaTabela(
    livro,
    "Bens",
    [
      { titulo: "Código", largura: 14 },
      { titulo: "Patrimônio", largura: 20, texto: true },
      { titulo: "Outros números", largura: 24, texto: true },
      { titulo: "Descrição", largura: 40 },
      { titulo: "Categoria", largura: 20 },
      { titulo: "Marca", largura: 16 },
      { titulo: "Modelo", largura: 20 },
      { titulo: "Nº de série", largura: 22, texto: true },
      { titulo: "Setor", largura: 22 },
      { titulo: "Local", largura: 20 },
      { titulo: "Conservação", largura: 14 },
      { titulo: "Status", largura: 16 },
      { titulo: "Origem", largura: 18 },
      { titulo: "Nome na rede", largura: 18, texto: true },
      { titulo: "Licença", largura: 30 },
      { titulo: "Guichê", largura: 10, texto: true },
      { titulo: "Monitor secundário", largura: 18 },
      { titulo: "Observação", largura: 50 },
    ],
    linhas.map((b) => [
      b.codigo,
      b.numero ?? (b.semPatrimonio ? "Sem patrimônio" : null),
      b.outrosNumeros,
      b.descricao,
      b.categoria,
      b.marca,
      b.modelo,
      b.numSerie,
      b.setor,
      b.local,
      rotuloConservacao(b.conservacao),
      rotuloStatus(b.status).rotulo,
      rotuloOrigem(b.origem),
      b.nomeRede,
      b.licenca,
      b.guiche,
      b.tipo !== "computador" ? null : b.temMonitor === null ? "Não informado" : !b.temMonitor ? "Não" : b.monitorMesmoPatrimonio ? "Sim (mesmo patrimônio)" : b.monitorSemPatrimonio ? "Sim (sem patrimônio)" : "Sim",
      b.observacao,
    ]),
  );

  return livro.xlsx.writeBuffer();
}
