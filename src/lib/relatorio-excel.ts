import "server-only";
import ExcelJS from "exceljs";
import type { itensParaRelatorio } from "./consultas-itens";
import { lerArquivo } from "./armazenamento";
import { ESTADOS, rotuloEstado } from "./itens";

type LinhaRelatorio = Awaited<ReturnType<typeof itensParaRelatorio>>[number];

export type ModoFotos = "link" | "miniatura";

const AZUL = "FF1D4ED8";
const CINZA_CLARO = "FFF1F5F9";
const MINIATURA_PX = 80; // lado máximo da miniatura na célula

/** O Excel não guarda fuso: grava a data já no horário de Brasília. */
const partesBrasilia = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
function dataBrasilia(d: Date) {
  const p = Object.fromEntries(partesBrasilia.formatToParts(d).map((x) => [x.type, x.value]));
  return new Date(Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second));
}

/** Largura e altura de um JPEG, lidas do cabeçalho. */
function dimensoesJpeg(b: Buffer): { w: number; h: number } | null {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marcador = b[i + 1];
    if (marcador >= 0xc0 && marcador <= 0xc3) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

/** Baixa as miniaturas em lotes, para não abrir centenas de conexões de uma vez. */
async function baixarMiniaturas(chaves: string[]) {
  const resultado = new Map<string, Buffer>();
  const LOTE = 16;
  for (let i = 0; i < chaves.length; i += LOTE) {
    const lote = chaves.slice(i, i + LOTE);
    const dados = await Promise.all(lote.map(lerArquivo));
    lote.forEach((chave, j) => dados[j] && resultado.set(chave, dados[j]));
  }
  return resultado;
}

function estilizarCabecalho(linha: ExcelJS.Row) {
  linha.font = { bold: true, color: { argb: "FFFFFFFF" } };
  linha.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } };
  linha.alignment = { vertical: "middle" };
  linha.height = 22;
}

export async function gerarRelatorioExcel({
  linhas,
  modoFotos,
  urlBase,
  geradoPor,
  filtrosDescritos,
}: {
  linhas: LinhaRelatorio[];
  modoFotos: ModoFotos;
  urlBase: string;
  geradoPor: string;
  filtrosDescritos: string[];
}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Catálogo Patrimonial";
  wb.created = new Date();

  // ---------- Aba Itens ----------
  const ws = wb.addWorksheet("Itens", { views: [{ state: "frozen", ySplit: 1 }] });
  const comMiniatura = modoFotos === "miniatura";

  ws.columns = [
    ...(comMiniatura ? [{ header: "Foto", key: "foto", width: 13 }] : []),
    { header: "Patrimônio", key: "numPatrimonio", width: 16 },
    { header: "Nº de série", key: "numSerie", width: 20 },
    { header: "Descrição", key: "descricao", width: 36 },
    { header: "Categoria", key: "categoria", width: 16 },
    { header: "Estado", key: "estado", width: 12 },
    { header: "Setor", key: "setor", width: 18 },
    { header: "Sala", key: "sala", width: 14 },
    { header: "Observação", key: "observacao", width: 40 },
    { header: "Fotos", key: "totalFotos", width: 7 },
    ...(comMiniatura ? [] : [{ header: "Link da foto", key: "linkFoto", width: 14 }]),
    { header: "Link do item", key: "linkItem", width: 14 },
    { header: "Cadastrado por", key: "criadoPor", width: 20 },
    { header: "Cadastrado em", key: "criadoEm", width: 17 },
    { header: "Atualizado por", key: "atualizadoPor", width: 20 },
    { header: "Atualizado em", key: "atualizadoEm", width: 17 },
  ];
  estilizarCabecalho(ws.getRow(1));

  const miniaturas = comMiniatura
    ? await baixarMiniaturas(linhas.flatMap((l) => (l.miniatura ? [l.miniatura] : [])))
    : new Map<string, Buffer>();

  for (const l of linhas) {
    const row = ws.addRow({
      numPatrimonio: l.numPatrimonio,
      numSerie: l.numSerie ?? "",
      descricao: l.descricao,
      categoria: l.categoria ?? "",
      estado: rotuloEstado(l.estado),
      setor: l.setor,
      sala: l.sala,
      observacao: l.observacao ?? "",
      totalFotos: l.totalFotos,
      linkFoto: l.foto ? { text: "Ver foto", hyperlink: `${urlBase}/${l.foto}` } : "",
      linkItem: { text: "Abrir item", hyperlink: `${urlBase}/itens/${l.id}` },
      criadoPor: l.criadoPor,
      criadoEm: dataBrasilia(l.criadoEm),
      atualizadoPor: l.atualizadoPor,
      atualizadoEm: dataBrasilia(l.atualizadoEm),
    });
    row.alignment = { vertical: "top", wrapText: true };

    const imagem = l.miniatura ? miniaturas.get(l.miniatura) : undefined;
    if (comMiniatura) {
      row.height = 64; // pontos (~85 px)
      if (imagem) {
        const dim = dimensoesJpeg(imagem) ?? { w: MINIATURA_PX, h: MINIATURA_PX };
        const escala = MINIATURA_PX / Math.max(dim.w, dim.h);
        const id = wb.addImage({ buffer: imagem as unknown as ExcelJS.Buffer, extension: "jpeg" });
        ws.addImage(id, {
          tl: { col: 0.1, row: row.number - 1 + 0.1 },
          ext: { width: Math.round(dim.w * escala), height: Math.round(dim.h * escala) },
          editAs: "oneCell",
          hyperlinks: l.foto ? { hyperlink: `${urlBase}/${l.foto}`, tooltip: "Ver foto" } : undefined,
        });
      }
    }
  }

  for (const chave of ["linkFoto", "linkItem"]) {
    if (!ws.columns.some((c) => c.key === chave)) continue;
    ws.getColumn(chave).font = { color: { argb: AZUL }, underline: true };
    ws.getRow(1).getCell(chave).font = { bold: true, color: { argb: "FFFFFFFF" } };
  }
  for (const chave of ["criadoEm", "atualizadoEm"]) ws.getColumn(chave).numFmt = "dd/mm/yyyy hh:mm";
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columnCount } };

  // ---------- Aba Resumo ----------
  const resumo = wb.addWorksheet("Resumo");
  resumo.columns = [{ width: 34 }, { width: 14 }];
  resumo.addRow(["Relatório de patrimônio"]).font = { bold: true, size: 14 };
  resumo.addRow(["Gerado em", dataBrasilia(new Date())]).getCell(2).numFmt = "dd/mm/yyyy hh:mm";
  resumo.addRow(["Gerado por", geradoPor]);
  resumo.addRow(["Filtros", filtrosDescritos.length ? filtrosDescritos.join(" · ") : "Nenhum (todos os itens)"]);
  resumo.addRow(["Total de itens", linhas.length]).font = { bold: true };
  resumo.addRow([]);

  estilizarCabecalho(resumo.addRow(["Estado", "Itens"]));
  for (const e of ESTADOS) {
    resumo.addRow([e.rotulo, linhas.filter((l) => l.estado === e.valor).length]);
  }
  resumo.addRow([]);

  estilizarCabecalho(resumo.addRow(["Setor / Sala", "Itens"]));
  const porLocal = new Map<string, { setor: number; salas: Map<string, number> }>();
  for (const l of linhas) {
    const s = porLocal.get(l.setor) ?? { setor: 0, salas: new Map() };
    s.setor += 1;
    s.salas.set(l.sala, (s.salas.get(l.sala) ?? 0) + 1);
    porLocal.set(l.setor, s);
  }
  for (const [setor, dados] of porLocal) {
    const r = resumo.addRow([setor, dados.setor]);
    r.font = { bold: true };
    r.fill = { type: "pattern", pattern: "solid", fgColor: { argb: CINZA_CLARO } };
    for (const [sala, n] of dados.salas) resumo.addRow([`    ${sala}`, n]);
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}
