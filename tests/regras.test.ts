import { describe, expect, it } from "vitest";
import { cobraSerie, conferirNumero, descreverFormato, esquemaFormato, exemploDeNumero, segueFormato, sugerirNumero, type FormatoNumero } from "@/lib/regras";
import { CEDIDA, PROPRIA, REGRAS } from "./apoio/regras";

const { formatos, origens } = REGRAS;
const conferir = (numero: string, origem = PROPRIA) => conferirNumero(numero, origem, formatos);

describe("formatos dos números", () => {
  it("reconhece os formatos cadastrados", () => {
    expect(conferir("77000000090001")).toEqual({ ok: true, formato: "Atual", detalhe: null, sugestao: null });
    expect(conferir("009903/S").formato).toBe("Com /S");
    expect(conferir("009903/s").formato).toBe("Com /S");
    expect(conferir("009902").formato).toBe("Antigo");
    expect(conferir("09904").formato).toBe("Antigo");
  });

  it("formato de uma origem só vale para os bens dela", () => {
    expect(conferir("9901", CEDIDA).ok).toBe(true);
    expect(conferir("9901")).toMatchObject({ ok: false, detalhe: null });
  });

  it("aponta o tamanho errado e sugere sem corrigir", () => {
    expect(conferir("770000000090002")).toMatchObject({ ok: false, detalhe: "tem 15 dígitos (o padrão tem 14)", sugestao: "77000000090002" });
    expect(conferir("7700000090012")).toMatchObject({ ok: false, sugestao: "77000000090012" });
    expect(conferir("770000000099")).toMatchObject({ ok: false, sugestao: null });
    expect(conferir("ABC-1")).toEqual({ ok: false, formato: null, detalhe: null, sugestao: null });
    expect(conferir("12000000099999").ok).toBe(false);
  });

  it("não sugere troca para número que já está certo", () => {
    expect(sugerirNumero("77000000090011", formatos)).toBeNull();
    const curto = { ...formatos[0], tamanhoMin: 11, tamanhoMax: 11 };
    expect(sugerirNumero("77000000090011", [curto, formatos[0]])).toBeNull();
  });

  it("sem formato que valha para a origem, qualquer número serve", () => {
    expect(conferirNumero("qualquer 1", PROPRIA, [])).toMatchObject({ ok: true, formato: null });
    expect(conferirNumero("qualquer 1", PROPRIA, [formatos[3]]).ok).toBe(true);
  });

  it("aceita letras no miolo só quando o formato permite, e trata símbolos do prefixo como texto", () => {
    const f: FormatoNumero = { id: "x", nome: "x", prefixo: "P.(", tamanhoMin: 3, tamanhoMax: 5, aceitaLetras: true, sufixo: "", origemId: null };
    expect(segueFormato("P.(A1-2", f)).toBe(true);
    expect(segueFormato("p.(abc", f)).toBe(true);
    expect(segueFormato("PX(ABC", f)).toBe(false);
    expect(segueFormato("P.(A 1", f)).toBe(false);
    expect(segueFormato("P.(ABC", { ...f, aceitaLetras: false })).toBe(false);
    expect(conferirNumero("P.(A", PROPRIA, [f]).detalhe).toBe("tem 4 caracteres (o padrão tem de 6 a 8)");
  });

  it("descreve o formato, e o exemplo segue a própria regra", () => {
    expect(formatos.map(descreverFormato)).toEqual(["77 + 12 dígitos", "6 dígitos + /S", "5 a 7 dígitos", "4 dígitos"]);
    for (const f of [...formatos, { ...formatos[0], aceitaLetras: true }]) expect(segueFormato(exemploDeNumero(f), f)).toBe(true);
  });

  it("valida o cadastro do formato", () => {
    const ok = { nome: "x", prefixo: " 77 ", tamanhoMin: "12", tamanhoMax: "12", aceitaLetras: false, sufixo: "", origemId: "" };
    expect(esquemaFormato.parse(ok)).toMatchObject({ prefixo: "77", tamanhoMin: 12, origemId: null });
    for (const ruim of [{ nome: " " }, { tamanhoMin: "0" }, { tamanhoMin: "" }, { tamanhoMax: "3" }, { tamanhoMax: "40" }, { prefixo: "7 7" }, { origemId: "x" }]) {
      expect(esquemaFormato.safeParse({ ...ok, ...ruim }).success, JSON.stringify(ruim)).toBe(false);
    }
  });
});

it("cada origem diz se cobra número de série", () => {
  expect(cobraSerie(origens, PROPRIA)).toBe(true);
  expect(cobraSerie(origens, CEDIDA)).toBe(false);
});
