// Um status novo precisa valer no banco, no formulário e no filtro da lista.
import { expect, it } from "vitest";
import { statusBemEnum } from "@/db/schema";
import { esquemaBem, esquemaLote, STATUS } from "@/lib/bens";
import { lerFiltros } from "@/lib/consultas-bens";

it("todo status do banco aparece nas opções, é aceito ao salvar e filtra a lista", () => {
  expect(STATUS.map((s) => s.valor)).toEqual(statusBemEnum.enumValues);
  for (const status of statusBemEnum.enumValues) {
    expect(esquemaBem.shape.status.parse(status)).toBe(status);
    expect(esquemaLote.shape.status.parse(status)).toBe(status);
    expect(lerFiltros({ status }).parametros.status).toBe(status);
  }
});
