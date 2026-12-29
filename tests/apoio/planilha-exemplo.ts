// Planilha pequena, montada em memória, com os casos difíceis da planilha real.
import ExcelJS from "exceljs";
import { planejarImportacao, type Existentes } from "@/lib/importacao/planejar";
import { abrirPlanilha } from "@/lib/importacao/planilha";
import { detectarTabelas } from "@/lib/importacao/tabelas";
import type { Regras } from "@/lib/regras";
import { REGRAS } from "./regras";

/** Importa como quem aceita tudo o que o painel sugere. */
export async function planejarSugeridas(bytes: Uint8Array, regras: Regras = REGRAS, existentes?: Existentes) {
  const grades = await abrirPlanilha(bytes);
  const tabelas = grades.flatMap((g) => detectarTabelas(g, regras.origens)).filter((t) => t.sugerida).map((t) => t.config);
  return planejarImportacao(grades, { tabelas, pularExistentes: true }, regras, existentes);
}

export async function planilhaExemplo(): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("Resumo").addRow(["Só fórmulas, não é importada"]);

  wb.addWorksheet("Inventário").addRows([
    ["Patrimônio", "Descrição", "Categoria", "Estado de conservação", "Localização"],
    ["77000000090001", "Computador", "Computadores", "Em manutenção", "Sala 101"], // linha 2
    ["770000000090002 / 009901", "PC Itautec", "Computadores", "Bom", "Sala 101"], // 3
    ["SEM PATRIMÔNIO", "Monitor Positivo", "Monitores", "Ótimo", "Sala 101"], // 4
    ["009902", "Armário", "Mobiliário", "Bom", "Sala 101"], // 5
    ["77000000090003", "Microfone", "Áudio e vídeo", "Ótimo", "NÃO INFORMADO"], // 6
    ["009903/S", "Frigobar", "Eletrodomésticos", "Ótimo", "Sala 101"], // 7
    ["77000000090004", "Monitor AOC", "Monitores", "Ótimo", "Sala 101"], // 8
  ]);

  wb.addWorksheet("Computadores").addRows([
    ["Setor", "Nome na rede", "Patrimônio", "Monitor (patrimônio)", "Número de série", "Licença usada", "Guichê"],
    ["JURÍDICO", "PCTESTE01", "77000000090005", "77000000090006", "SERIE001", "lic@exemplo", ""], // 2: monitor ok
    ["JURÍDICO", "PCTESTE02", "77000000090001", "", "", "lic@exemplo", ""], // 3: repetido, sem série/monitor
    ["ATENDIMENTO", "PCTESTE03", "77000000090007", "X", "SERIE002", "lic@exemplo", "1"], // 4: X
    ["ATENDIMENTO", "PCTESTE04", "SEM PATRIMÔNIO", "7700000000", "SERIE003", "", "Sem Guichê"], // 5
    ["ATENDIMENTO", "PCTESTE05", "77000000090008", "77000000090004", "SERIE004", "lic@exemplo", ""], // 6: ambíguo
  ]);

  wb.addWorksheet("Telas Secundárias").addRows([
    ["Setor", "Patrimônio", "Número de série"],
    ["JURÍDICO", "77000000090006", "TELA000000001"],
    ["ATENDIMENTO", "77000000090004", "TELA000000002"],
    ["ATENDIMENTO", "SEM PATRIMÔNIO", "TELA000000003"],
  ]);

  wb.addWorksheet("Cedidos").addRows([
    ["Patrimônio", "Objeto", "Modelo"],
    ["9901", "Computador", "Itautec"],
    ["9902", "Monitor", "Infoway"],
  ]);

  // Patrimônio gravado como número (o Excel perde zeros à esquerda): deve gerar aviso.
  wb.getWorksheet("Cedidos")!.addRow([9903, "Computador", "ThinkCentre"]);

  wb.addWorksheet("Pendências").addRow(["Aba", "Patrimônio", "Item", "Problema"]);
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
