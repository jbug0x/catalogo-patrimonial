import { describe, expect, it } from "vitest";
import { comVoltar, destinoDepoisDeSalvar, lerVoltar } from "@/lib/voltar";

describe("voltar para a tela de onde se veio", () => {
  it("aceita só Bens e Pendências", () => {
    expect(lerVoltar("/pendencias?tipo=sem_setor&pagina=2")).toBe("/pendencias?tipo=sem_setor&pagina=2");
    expect(lerVoltar("/bens?status=guardado&pagina=3")).toBe("/bens?status=guardado&pagina=3");
    expect(lerVoltar("/bens")).toBe("/bens");
    for (const v of [
      "https://exemplo.com",
      "//exemplo.com/bens?q=a",
      "/bens/../admin",
      "/bens/novo",
      "\\\\exemplo.com",
      "/pendencias?tipo=a&x=//b",
      undefined,
      ["/bens"],
    ]) {
      expect(lerVoltar(v)).toBeUndefined();
    }
  });
  it("descarta da lista o que não é filtro", () => {
    expect(lerVoltar("/bens?status=guardado&salvo=editado&voltar=//x")).toBe("/bens?status=guardado");
  });
  it("busca com acento, espaço e & vai e volta igual", () => {
    const lista = `/bens?${new URLSearchParams({ q: "sala 1 & café", status: "guardado" })}`;
    const link = new URL(comVoltar("/bens/1", lista), "http://x");
    expect(lerVoltar(link.searchParams.get("voltar"))).toBe(lista);
  });
  it("Pendências: volta para a aba com o aviso", () => {
    const v = "/pendencias?tipo=sem_setor";
    expect(comVoltar("/bens/1/editar", v)).toBe("/bens/1/editar?voltar=%2Fpendencias%3Ftipo%3Dsem_setor");
    expect(destinoDepoisDeSalvar("1", "editado", v)).toBe(`${v}&salvo=editado&bem=1`);
    expect(destinoDepoisDeSalvar("1", null, v)).toBe(v);
  });
  it("Bens: volta para a ficha, que guarda os filtros", () => {
    expect(destinoDepoisDeSalvar("1", "editado", undefined)).toBe("/bens/1?salvo=editado");
    const ficha = new URL(destinoDepoisDeSalvar("1", "editado", "/bens?status=guardado"), "http://x");
    expect(ficha.pathname).toBe("/bens/1");
    expect(lerVoltar(ficha.searchParams.get("voltar"))).toBe("/bens?status=guardado");
  });
});
