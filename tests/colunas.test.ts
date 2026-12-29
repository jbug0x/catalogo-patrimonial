import { describe, expect, it } from "vitest";
import { distribuir, equilibrar } from "@/lib/colunas";

const alturas = (l: { altura: number }[]) => l.map((x) => x.altura);

describe("colunas da ficha", () => {
  it("põe cada quadro na coluna mais baixa, sem perder nenhum", () => {
    const c = distribuir([{ altura: 200 }, { altura: 100 }, { altura: 50 }], 300, 100);
    expect([alturas(c.esquerda), alturas(c.direita)]).toEqual([[100], [200, 50]]);
  });
  it("aceita lista vazia", () => expect(distribuir([], 1, 2)).toEqual({ esquerda: [], direita: [] }));
});

describe("colunas equilibradas", () => {
  it("encaixa os mais altos primeiro e mantém a ordem dada", () => {
    expect(equilibrar([{ altura: 50 }, { altura: 300 }, { altura: 200 }, { altura: 60 }]).map(alturas)).toEqual([[300], [50, 200, 60]]);
  });
  it("com um quadro só, devolve uma coluna", () => expect(equilibrar([{ altura: 9 }]).map(alturas)).toEqual([[9]]));
  it("com nenhum, devolve nenhuma", () => expect(equilibrar([])).toEqual([]));
});
