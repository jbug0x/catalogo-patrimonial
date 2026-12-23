import { describe, expect, it } from "vitest";
import { classificarNumero, conferirFormato, ehSemPatrimonio, separarNumeros, sugerirNumeroPadrao } from "@/lib/patrimonio";

describe("números de patrimônio", () => {
  it("classifica os formatos aceitos", () => {
    expect(classificarNumero("77000000090001", "procon")).toBe("padrao");
    expect(classificarNumero("009903/S", "procon")).toBe("sufixo_s");
    expect(classificarNumero("009902", "procon")).toBe("antigo");
    expect(classificarNumero("09904", "procon")).toBe("antigo");
    expect(classificarNumero("9901", "sebrae")).toBe("sebrae");
  });

  it("confere o formato enquanto se digita, com a correção provável", () => {
    expect(conferirFormato("77000000090001", "procon")).toMatchObject({ ok: true, sugestao: null });
    expect(conferirFormato("770000000090002", "procon")).toMatchObject({ ok: false, sugestao: "77000000090002" });
    expect(conferirFormato("770000000090002", "procon").texto).toMatch(/15 dígitos/);
    expect(conferirFormato("ABC-1", "procon")).toEqual({ ok: false, texto: "Fora do padrão", sugestao: null });
    expect(conferirFormato("9901", "sebrae").ok).toBe(true);
    expect(conferirFormato("9901", "procon").ok).toBe(false);
  });

  it("marca como fora do padrão o 77 com dígitos a mais ou a menos", () => {
    expect(classificarNumero("770000000090002", "procon")).toBe("fora_padrao"); // 15
    expect(classificarNumero("7700000090012", "procon")).toBe("fora_padrao"); // 13
    expect(classificarNumero("770000000099", "procon")).toBe("fora_padrao"); // 12
    expect(classificarNumero("7700000000", "procon")).toBe("fora_padrao"); // 10
    expect(classificarNumero("9901", "procon")).toBe("fora_padrao"); // 4 dígitos fora do Sebrae
    expect(classificarNumero("12000000099999", "procon")).toBe("fora_padrao");
  });

  it("separa vários números sem quebrar o /S", () => {
    expect(separarNumeros("77000000090009 / 9900002 / 77000000090010")).toEqual([
      "77000000090009",
      "9900002",
      "77000000090010",
    ]);
    expect(separarNumeros("009903/S")).toEqual(["009903/S"]);
    expect(separarNumeros("770000000090002 / 009901")).toEqual(["770000000090002", "009901"]);
  });

  it("reconhece SEM PATRIMÔNIO em várias grafias", () => {
    expect(ehSemPatrimonio("SEM PATRIMÔNIO")).toBe(true);
    expect(ehSemPatrimonio("sem patrimonio")).toBe(true);
    expect(ehSemPatrimonio("77000000090001")).toBe(false);
  });

  it("sugere o número provável sem alterar nada", () => {
    expect(sugerirNumeroPadrao("770000000090011")).toBe("77000000090011");
    expect(sugerirNumeroPadrao("7700000090012")).toBe("77000000090012");
    expect(sugerirNumeroPadrao("77000000090011")).toBeNull();
  });
});
