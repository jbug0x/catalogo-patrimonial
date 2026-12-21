// Leitura do .xlsx: devolve as linhas de cada aba conhecida, com os valores em texto,
// exatamente como estão (só tira espaços nas pontas).
import ExcelJS from "exceljs";
import { normalizarTexto } from "../patrimonio";

export type NomeAba = "Inventário" | "Computadores" | "Telas Secundárias" | "Sebrae";

/** Colunas lidas de cada aba: chave interna → título da coluna na planilha. */
export const COLUNAS = {
  "Inventário": {
    patrimonio: "Patrimônio",
    descricao: "Descrição",
    categoria: "Categoria",
    estado: "Estado de conservação",
    localizacao: "Localização",
  },
  Computadores: {
    setor: "Setor",
    nomeRede: "Nome na rede",
    patrimonio: "Patrimônio",
    monitor: "Monitor (patrimônio)",
    numSerie: "Número de série",
    licenca: "Licença usada",
    guiche: "Guichê",
  },
  "Telas Secundárias": {
    setor: "Setor",
    patrimonio: "Patrimônio",
    numSerie: "Número de série",
  },
  Sebrae: {
    patrimonio: "Patrimônio",
    objeto: "Objeto",
    modelo: "Modelo",
  },
} as const satisfies Record<NomeAba, Record<string, string>>;

export type ColunasDe<A extends NomeAba> = keyof (typeof COLUNAS)[A];

export type LinhaLida<A extends NomeAba = NomeAba> = {
  aba: A;
  /** Número da linha no Excel (a 1 é o cabeçalho). */
  linha: number;
  valores: Record<ColunasDe<A> & string, string>;
  /** Avisos da leitura, ex.: célula gravada como número. */
  avisos: string[];
};

export type PlanilhaLida = {
  linhas: { [A in NomeAba]: LinhaLida<A>[] };
  /** Abas da planilha que não são importadas (ex.: Resumo, Pendências). */
  abasIgnoradas: string[];
};

export class ErroPlanilha extends Error {}

function textoDaCelula(valor: ExcelJS.CellValue): { texto: string; numerico: boolean } {
  if (valor === null || valor === undefined) return { texto: "", numerico: false };
  if (typeof valor === "number") return { texto: String(valor), numerico: true };
  if (typeof valor === "string") return { texto: valor.trim(), numerico: false };
  if (typeof valor === "boolean") return { texto: valor ? "VERDADEIRO" : "FALSO", numerico: false };
  if (valor instanceof Date) return { texto: valor.toISOString().slice(0, 10), numerico: false };
  if ("richText" in valor) return { texto: valor.richText.map((t) => t.text).join("").trim(), numerico: false };
  if ("formula" in valor || "sharedFormula" in valor) {
    const r = (valor as ExcelJS.CellFormulaValue).result;
    if (r === undefined || r === null || typeof r === "object") return { texto: "", numerico: false };
    return textoDaCelula(r as ExcelJS.CellValue);
  }
  if ("text" in valor) return { texto: String(valor.text).trim(), numerico: false };
  if ("error" in valor) return { texto: "", numerico: false };
  return { texto: "", numerico: false };
}

function lerAba<A extends NomeAba>(ws: ExcelJS.Worksheet, aba: A): LinhaLida<A>[] {
  const colunas = COLUNAS[aba] as Record<string, string>;
  const cabecalho = ws.getRow(1);
  const posicao = new Map<string, number>();
  cabecalho.eachCell((celula, col) => {
    const titulo = normalizarTexto(textoDaCelula(celula.value).texto);
    if (titulo && !posicao.has(titulo)) posicao.set(titulo, col);
  });

  const indices: [string, number][] = [];
  const faltando: string[] = [];
  for (const [chave, titulo] of Object.entries(colunas)) {
    const col = posicao.get(normalizarTexto(titulo));
    if (col) indices.push([chave, col]);
    else faltando.push(`"${titulo}"`);
  }
  if (faltando.length) {
    throw new ErroPlanilha(`Aba "${ws.name}": não encontrei a(s) coluna(s) ${faltando.join(", ")} na linha 1.`);
  }

  const linhas: LinhaLida<A>[] = [];
  for (let n = 2; n <= ws.rowCount; n++) {
    const row = ws.getRow(n);
    const valores: Record<string, string> = {};
    const avisos: string[] = [];
    for (const [chave, col] of indices) {
      const { texto, numerico } = textoDaCelula(row.getCell(col).value);
      valores[chave] = texto;
      if (numerico && chave === "patrimonio") {
        avisos.push(
          `A célula de ${colunas[chave]} estava gravada como número no Excel; zeros à esquerda podem ter se perdido.`,
        );
      }
    }
    if (Object.values(valores).every((v) => v === "")) continue; // linha vazia
    linhas.push({ aba, linha: n, valores: valores as LinhaLida<A>["valores"], avisos });
  }
  return linhas;
}

export async function lerPlanilha(arquivo: ArrayBuffer | Uint8Array): Promise<PlanilhaLida> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(arquivo as ArrayBuffer);
  } catch {
    throw new ErroPlanilha("Não consegui abrir o arquivo. Ele precisa ser uma planilha .xlsx.");
  }

  const nomes = Object.keys(COLUNAS) as NomeAba[];
  const resultado: PlanilhaLida = {
    linhas: { "Inventário": [], Computadores: [], "Telas Secundárias": [], Sebrae: [] },
    abasIgnoradas: [],
  };
  let encontradas = 0;
  for (const ws of wb.worksheets) {
    const aba = nomes.find((n) => normalizarTexto(n) === normalizarTexto(ws.name));
    if (!aba) {
      resultado.abasIgnoradas.push(ws.name);
      continue;
    }
    encontradas++;
    (resultado.linhas as Record<NomeAba, LinhaLida[]>)[aba] = lerAba(ws, aba);
  }
  if (!encontradas) {
    throw new ErroPlanilha(`Nenhuma aba reconhecida. A planilha precisa ter pelo menos uma destas: ${nomes.join(", ")}.`);
  }
  return resultado;
}
