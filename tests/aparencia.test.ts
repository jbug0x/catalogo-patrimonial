import { describe, expect, it } from "vitest";
import { APARENCIA_PADRAO, esquemaAparencia, tipoDaLogo, tituloDoSistema, variaveisCss } from "@/lib/aparencia";
import { contraste, contrasteComBranco, corLegivel, escalaDeTons, escalaEscura, SUPERFICIE_ESCURA, TONS } from "@/lib/cores";
import { lerValorDoTema } from "@/lib/tema";

describe("cores", () => {
  it("mantém a cor escolhida quando texto branco fica legível sobre ela", () => {
    expect(corLegivel("#3F4FA3")).toBe("#3f4fa3");
    expect(escalaDeTons("#3f4fa3")[700]).toBe("#3f4fa3");
  });

  it("escurece a cor clara demais até ficar legível, inclusive os extremos", () => {
    for (const cor of ["#ffd400", "#ffffff", "#00ff00", "#ff8800", "#7fdbff"]) {
      const { 700: principal, 800: escuro } = escalaDeTons(cor);
      expect(contrasteComBranco(principal)).toBeGreaterThanOrEqual(4.5);
      expect(contrasteComBranco(escuro)).toBeGreaterThan(contrasteComBranco(principal));
    }
    expect(escalaDeTons("#000000")[900]).toBe("#000000");
  });

  it("os tons vão do mais claro ao mais escuro", () => {
    const contrastes = TONS.map((t) => contrasteComBranco(escalaDeTons("#c00000")[t]));
    expect(contrastes).toEqual([...contrastes].sort((a, b) => a - b));
  });
});

describe("aparência", () => {
  it("o padrão é válido e não cita nenhuma instituição", () => {
    expect(esquemaAparencia.parse(APARENCIA_PADRAO)).toEqual(APARENCIA_PADRAO);
    expect([APARENCIA_PADRAO.instituicao, APARENCIA_PADRAO.orgaoSuperior, APARENCIA_PADRAO.unidade]).toEqual(["", "", ""]);
  });

  it("recusa cor que não é #rrggbb e link que não é http", () => {
    const com = (mudanca: object) => esquemaAparencia.safeParse({ ...APARENCIA_PADRAO, ...mudanca }).success;
    expect(com({ corPrincipal: "#ABCDEF" })).toBe(true);
    expect(com({ corPrincipal: "red;background:url(x)" })).toBe(false);
    expect(com({ codigoFonte: "javascript:alert(1)" })).toBe(false);
    expect(com({ codigoFonte: "https://exemplo.org/codigo" })).toBe(true);
    expect(com({ nomeSistema: "  " })).toBe(false);
  });

  it("título junta o nome e a unidade", () => {
    expect(tituloDoSistema({ nomeSistema: "Patrimônio", unidade: "TI" })).toBe("Patrimônio TI");
    expect(tituloDoSistema({ nomeSistema: "Patrimônio", unidade: "" })).toBe("Patrimônio");
  });

  it("gera as variáveis que o CSS usa, em cada tema", () => {
    expect(variaveisCss(APARENCIA_PADRAO, "claro")["--color-blue-700"]).toBe(APARENCIA_PADRAO.corPrincipal);
    for (const corPrincipal of ["#3f4fa3", "#ffd400", "#000000", "#ffffff", "#c00000", "#00ff00"]) {
      for (const tema of ["claro", "escuro"] as const) {
        const v = variaveisCss({ corPrincipal }, tema);
        expect(contraste(v["--color-sobre"], v["--color-blue-700"]), `${corPrincipal} ${tema}`).toBeGreaterThanOrEqual(4.5);
      }
      expect(contraste(escalaEscura(corPrincipal)[700], SUPERFICIE_ESCURA)).toBeGreaterThanOrEqual(6);
    }
    expect(escalaEscura("#ffd400")[700]).toBe("#ffd400");
  });

  it("tema: escuro é o padrão", () => {
    expect([undefined, "", "xx", "escuro", "claro"].map(lerValorDoTema)).toEqual(["escuro", "escuro", "escuro", "escuro", "claro"]);
  });

  it("reconhece a logo pelo conteúdo e recusa SVG", () => {
    expect(tipoDaLogo(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(tipoDaLogo(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(tipoDaLogo(new TextEncoder().encode("RIFF0000WEBPVP8 "))).toBe("image/webp");
    expect(tipoDaLogo(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
  });
});
