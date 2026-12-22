import { describe, expect, it } from "vitest";
import { comVoltar, destinoDepoisDeSalvar, voltarParaPendencias } from "@/lib/voltar";

describe("voltar para Pendências", () => {
  it("aceita só a tela de Pendências", () => {
    expect(voltarParaPendencias("/pendencias?tipo=sem_setor&pagina=2")).toBe("/pendencias?tipo=sem_setor&pagina=2");
    for (const v of ["https://exemplo.com", "//exemplo.com/pendencias?tipo=a", "/pendencias?tipo=a&x=//b", "/bens", undefined, ["/pendencias?tipo=a"]]) {
      expect(voltarParaPendencias(v)).toBeUndefined();
    }
  });
  it("leva de volta com o aviso, ou para a ficha", () => {
    const v = "/pendencias?tipo=sem_setor";
    expect(comVoltar("/bens/1/editar", v)).toBe("/bens/1/editar?voltar=%2Fpendencias%3Ftipo%3Dsem_setor");
    expect(destinoDepoisDeSalvar("1", "editado", v)).toBe(`${v}&salvo=editado&bem=1`);
    expect(destinoDepoisDeSalvar("1", "editado", undefined)).toBe("/bens/1?salvo=editado");
    expect(destinoDepoisDeSalvar("1", null, v)).toBe(v);
  });
});
