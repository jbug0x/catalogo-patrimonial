// Leitura do .xlsx: cada aba vira uma grade de textos, exatamente como estão na planilha
// (só tira espaços nas pontas). Quem encontra as tabelas é o tabelas.ts.
import ExcelJS from "exceljs";

export type Celula = { texto: string; numerico: boolean };
export type Grade = {
  aba: string;
  oculta: boolean;
  /** Linhas com algo escrito, em ordem: número da linha no Excel → coluna → célula. */
  linhas: Map<number, Map<number, Celula>>;
};

export class ErroPlanilha extends Error {}

function lerCelula(valor: ExcelJS.CellValue): Celula {
  const t = (texto: string, numerico = false) => ({ texto: texto.trim(), numerico });
  if (valor === null || valor === undefined) return t("");
  if (typeof valor === "number") return t(String(valor), true);
  if (typeof valor === "string") return t(valor);
  if (typeof valor === "boolean") return t(valor ? "VERDADEIRO" : "FALSO");
  if (valor instanceof Date) return t(valor.toISOString().slice(0, 10));
  if ("richText" in valor) return t(valor.richText.map((r) => r.text).join(""));
  if ("formula" in valor || "sharedFormula" in valor) {
    const r = (valor as ExcelJS.CellFormulaValue).result;
    if (r === undefined || r === null || (typeof r === "object" && !(r instanceof Date))) return t("");
    return lerCelula(r as ExcelJS.CellValue);
  }
  if ("text" in valor) {
    const texto = valor.text as unknown;
    return typeof texto === "object" ? lerCelula(texto as ExcelJS.CellValue) : t(String(texto));
  }
  return t("");
}

export async function abrirPlanilha(arquivo: ArrayBuffer | Uint8Array): Promise<Grade[]> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(arquivo as ArrayBuffer);
  } catch {
    throw new ErroPlanilha("Não consegui abrir o arquivo. Ele precisa ser uma planilha .xlsx.");
  }
  return wb.worksheets.map((ws) => {
    const linhas: Grade["linhas"] = new Map();
    ws.eachRow((row, n) => {
      const celulas = new Map<number, Celula>();
      row.eachCell((celula, col) => {
        // Mesclada para o lado (título da tabela): vale só na primeira coluna.
        // Mesclada para baixo (um setor para várias linhas): vale em todas as linhas.
        if (celula.isMerged && Number(celula.master.col) !== col) return;
        const c = lerCelula(celula.value);
        if (c.texto) celulas.set(col, c);
      });
      if (celulas.size) linhas.set(n, celulas);
    });
    return { aba: ws.name, oculta: ws.state !== "visible", linhas };
  });
}
