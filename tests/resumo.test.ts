import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import type { Pendencia } from "@/lib/pendencias";
import { calcularResumo, type LinhaResumo } from "@/lib/resumo";
import { gerarExcelResumo } from "@/lib/resumo-excel";

let n = 0;
const bem = (v: Partial<LinhaResumo> = {}): LinhaResumo => ({
  id: `b${++n}`, codigo: `BEM-${n}`, numero: null, semPatrimonio: false, outrosNumeros: null, descricao: "Item",
  categoriaId: "c1", categoria: "Rede", tipo: "geral", marca: null, modelo: null, numSerie: null,
  setorId: null, setor: null, localId: null, local: null, conservacao: null, status: "ativo", origem: "Própria",
  observacao: null, nomeRede: null, licenca: null, guiche: null, temMonitor: null, monitorMesmoPatrimonio: false, monitorSemPatrimonio: false, ...v,
});
const pc = (v: Partial<LinhaResumo> = {}) => bem({ categoriaId: "c2", categoria: "Computadores", tipo: "computador", ...v });
const pend = (tipo: Pendencia["tipo"], ...bemIds: string[]): Pendencia => ({ tipo, chave: tipo + bemIds, descricao: "x", bemIds });

const a = bem({ conservacao: "bom", numero: "00000000000001", setorId: "s1", setor: "RH" });
const b = bem({ conservacao: "otimo", status: "em_manutencao" });
const c = pc({ temMonitor: true, setorId: "s1", setor: "RH" });
const d = pc({ temMonitor: false });
const e = pc();
const linhas = [a, b, c, d, e];
const pendencias = [pend("sem_patrimonio", b.id), pend("sem_setor", b.id), pend("numero_repetido", a.id, "fora"), pend("sem_setor", "fora")];
const r = calcularResumo(linhas, pendencias);

describe("resumo", () => {
  it("conta o geral, e um bem com várias pendências conta uma vez", () => {
    expect(r.geral).toMatchObject({ total: 5, semConservacao: 3, emManutencao: 1, semPatrimonio: 4, comPendencia: 2 });
    expect(r.geral.conservacao).toMatchObject({ bom: 1, otimo: 1, ruim: 0 });
  });

  it("cada agrupamento soma o total, com o que falta preencher no fim", () => {
    for (const g of Object.values(r.por)) expect(g.reduce((t, x) => t + x.total, 0)).toBe(5);
    expect(r.por.categoria.map((g) => [g.nome, g.total])).toEqual([["Computadores", 3], ["Rede", 2]]);
    expect(r.por.setor.map((g) => [g.id, g.nome, g.total])).toEqual([["s1", "RH", 2], ["sem", "Sem setor", 3]]);
  });

  it("separa computadores por monitor secundário", () => {
    expect(r.computadores.geral).toMatchObject({ total: 3, comMonitor: 1, semMonitor: 1, naoInformado: 1 });
    expect(r.computadores.porSetor.map((g) => g.total)).toEqual([1, 2]);
  });

  it("só considera pendências que envolvem os bens filtrados", () => {
    expect(r.pendencias.total).toBe(3);
  });

  it("funciona sem nenhum bem", () => {
    expect(calcularResumo([], pendencias)).toMatchObject({ geral: { total: 0 }, pendencias: { total: 0 } });
  });

  it("gera o Excel com os mesmos números e patrimônio como texto", async () => {
    const livro = new ExcelJS.Workbook();
    await livro.xlsx.load((await gerarExcelResumo(r, linhas, ["Setor: RH"], { nomeSistema: "Bens", unidade: "TI", corPrincipal: "#c00000" })) as ArrayBuffer);
    const capa = livro.getWorksheet("Resumo")!;
    expect(capa.getCell("A1").value).toBe("Bens TI: resumo");
    expect(capa.getCell("A5").fill).toMatchObject({ fgColor: { argb: "FFC00000" } });
    expect(livro.worksheets.map((w) => w.name)).toEqual([
      "Resumo", "Por categoria", "Por setor", "Por local", "Computadores por setor", "Pendências", "Bens",
    ]);
    const cat = livro.getWorksheet("Por categoria")!;
    expect([cat.getCell("A2").value, cat.getCell("B2").value, cat.getCell("A4").value, cat.getCell("B4").value]).toEqual(["Computadores", 3, "Total", 5]);
    const bens = livro.getWorksheet("Bens")!;
    expect(bens.getCell("B2").value).toBe("00000000000001");
    expect(bens.getCell("B2").numFmt).toBe("@");
    expect(bens.rowCount).toBe(6);
  });
});
