// Roda só onde a planilha real está em dados/ (ela não vai para o git).
// Confere contagens e usa a aba "Pendências", feita à mão, como gabarito do detector.
import { existsSync, readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { bensDoPlanoParaPendencias, type BemPlanejado } from "@/lib/importacao/planejar";
import { separarNumeros } from "@/lib/patrimonio";
import { detectarPendencias, type Pendencia } from "@/lib/pendencias";
import { REGRAS } from "./apoio/regras";
import { planejarSugeridas } from "./apoio/planilha-exemplo";

const ARQUIVO = "dados/Patrimonios do GTI NUINF - organizado.xlsx";

describe.skipIf(!existsSync(ARQUIVO))("planilha real (dados/)", async () => {
  const bytes = existsSync(ARQUIVO) ? readFileSync(ARQUIVO) : Buffer.alloc(0);
  const plano = bytes.length ? await planejarSugeridas(bytes, REGRAS) : null!;
  const pendencias = bytes.length ? detectarPendencias(bensDoPlanoParaPendencias(plano), REGRAS) : [];

  it("importa todas as linhas das quatro abas", () => {
    expect(plano.abas).toEqual([
      { aba: "Inventário", bens: 252 },
      { aba: "Computadores", bens: 94 },
      { aba: "Telas Secundárias", bens: 69 },
      { aba: "Sebrae", bens: 131 },
    ]);
    // Totais da aba Resumo.
    const inv = plano.bens.filter((b) => b.aba === "Inventário");
    expect(inv.filter((b) => b.conservacao === "otimo")).toHaveLength(145);
    expect(inv.filter((b) => b.conservacao === "bom")).toHaveLength(106);
    expect(inv.filter((b) => b.status === "em_manutencao")).toHaveLength(1);
    expect(inv.filter((b) => b.numeros.length === 0)).toHaveLength(16);
  });

  it("encontra tudo o que a aba Pendências lista", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(bytes as unknown as ArrayBuffer);
    const ws = wb.getWorksheet("Pendências")!;
    const texto = (v: ExcelJS.CellValue) => (v === null || v === undefined ? "" : String(v).trim());

    const porRotulo = (rotulo: string) => plano.bens.filter((b) => b.rotulo === rotulo).map((b) => b.ref);
    const comNumero = (n: string) => plano.bens.filter((b) => b.numeros.some((x) => x.numero === n)).map((b) => b.ref);
    const achou = (tipos: string[], filtro: (p: Pendencia) => boolean) =>
      pendencias.some((p) => tipos.includes(p.tipo) && filtro(p));
    const tem = (refs: string[]) => (p: Pendencia) => p.bemIds.some((id) => refs.includes(id));

    const naoEncontradas: string[] = [];
    ws.eachRow((row, n) => {
      if (n === 1) return;
      const celulas = (row.values as ExcelJS.CellValue[]).slice(1).map(texto).filter(Boolean);
      const [, patrimonio] = celulas;
      const problema = celulas.at(-1)!;
      const item = celulas.slice(2, -1).join(" | ");
      const maquina = item.split(" | ")[0].split(" ×")[0].split(",")[0];
      let ok: boolean;

      if (/repetido|mesmo patrimônio em mais|aparece no setor/i.test(problema)) {
        ok = achou(["numero_repetido"], (p) => p.numero === patrimonio);
      } else if (/dígitos fora do padrão \(14\)/.test(problema)) {
        ok = achou(["numero_fora_padrao"], (p) => p.numero === separarNumeros(patrimonio)[0]);
      } else if (/patrimônio do computador incompleto/i.test(problema)) {
        ok = achou(["numero_fora_padrao"], (p) => p.numero === patrimonio && tem(porRotulo(maquina))(p));
      } else if (/localização não informada/i.test(problema)) {
        ok = achou(["sem_localizacao"], tem(comNumero(patrimonio)));
      } else if (/monitor/i.test(problema)) {
        ok = achou(["monitor_nao_encontrado", "monitor_ambiguo"], tem(porRotulo(maquina)));
      } else if (/computador sem patrimônio/i.test(problema)) {
        ok = achou(["sem_patrimonio"], tem(porRotulo(maquina)));
      } else if (/número de série não informado/i.test(problema)) {
        ok = achou(["computador_sem_serie"], tem(porRotulo(maquina)));
      } else if (/licença não informada/i.test(problema)) {
        ok = achou(["computador_sem_licenca"], tem(porRotulo(maquina)));
      } else if (/tela sem patrimônio/i.test(problema)) {
        const serie = item.match(/série (\S+)/)?.[1];
        const tela = plano.bens.filter((b: BemPlanejado) => b.numSerie === serie).map((b) => b.ref);
        ok = achou(["sem_patrimonio"], tem(tela));
      } else if (/série com dígitos fora do padrão/i.test(problema)) {
        ok = achou(["serie_fora_padrao"], tem(plano.bens.filter((b) => b.numSerie === item).map((b) => b.ref)));
      } else {
        ok = false;
      }
      if (!ok) naoEncontradas.push(`linha ${n}: ${celulas.join(" | ")}`);
    });

    expect(naoEncontradas).toEqual([]);
  });
});
