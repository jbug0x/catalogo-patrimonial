import { describe, expect, it } from "vitest";
import { APARENCIA_PADRAO } from "@/lib/aparencia";
import { compararModelos, gerarArquivo, lerArquivo, nomeLivre, NOME_ANTERIOR, regrasComModelo, type Modelo } from "@/lib/modelos";
import { conferirNumero } from "@/lib/regras";
import { CEDIDA, PROPRIA, REGRAS } from "./apoio/regras";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]).toString("base64");
const { codigoFonte, ...visual } = APARENCIA_PADRAO;
const base = (): Modelo => ({
  aparencia: { ...visual, instituicao: "Prefeitura", logo: PNG },
  origens: [
    { nome: "Própria", cobraSerie: true, padrao: true, ativo: true },
    { nome: "Cedida", cobraSerie: false, padrao: false, ativo: true },
  ],
  formatos: [{ nome: "Plaqueta", prefixo: "PM-", tamanhoMin: 5, tamanhoMax: 5, aceitaLetras: false, sufixo: "", origem: "Cedida" }],
});
const arquivoCom = (mudar: (d: Record<string, unknown> & Modelo) => void) => {
  const d = JSON.parse(gerarArquivo("x", base()));
  mudar(d);
  return JSON.stringify(d);
};

describe("arquivo do modelo", () => {
  it("exportar e importar devolve o mesmo modelo, sem o link do código-fonte", () => {
    const texto = gerarArquivo("Prefeitura", base());
    expect(lerArquivo(texto)).toEqual({ nome: "Prefeitura", modelo: base() });
    expect(lerArquivo("\uFEFF" + texto).nome).toBe("Prefeitura");
    expect(texto).not.toContain(codigoFonte);
  });

  it("recusa arquivo que não serve, dizendo o motivo", () => {
    const casos: [string, RegExp][] = [
      ["{", /JSON válido/],
      ["[]", /não é um modelo/],
      ['{"nome":"x"}', /não é um modelo/],
      [arquivoCom((d) => (d.versao = 2)), /versão mais nova/],
      [arquivoCom((d) => (d.nome = " ")), /sem nome/],
      [arquivoCom((d) => (d.aparencia.corPrincipal = "red")), /Cor principal/],
      [arquivoCom((d) => (d.aparencia.logo = Buffer.from("<svg/>").toString("base64"))), /logo/],
      [arquivoCom((d) => (d.aparencia.logo = "não é base64")), /logo/],
      [arquivoCom((d) => (d.origens[1].padrao = true)), /origem padrão/],
      [arquivoCom((d) => (d.origens = [])), /origem padrão/],
      [arquivoCom((d) => (d.origens[0].ativo = false)), /origem padrão/],
      [arquivoCom((d) => (d.origens[1].nome = "PRÓPRIA")), /duas origens/],
      [arquivoCom((d) => (d.formatos[0].origem = "Outra")), /cita uma origem/],
      [arquivoCom((d) => d.formatos.push(d.formatos[0])), /dois formatos/],
      [arquivoCom((d) => (d.formatos[0].tamanhoMax = 2)), /máximo/],
      [arquivoCom((d) => (d.formatos[0].prefixo = "a\u0000")), /JSON válido/],
    ];
    for (const [texto, erro] of casos) expect(() => lerArquivo(texto), String(erro)).toThrow(erro);
  });

  it("dá um nome livre ao importar um repetido", () => {
    expect(nomeLivre("A", ["B"])).toBe("A");
    expect(nomeLivre("a", ["A", "a (2)"])).toBe("a (3)");
    expect(nomeLivre(NOME_ANTERIOR, [])).toBe(`${NOME_ANTERIOR} (2)`);
    expect(nomeLivre("x".repeat(80), ["x".repeat(80)])).toHaveLength(80);
  });
});

describe("trocar de modelo", () => {
  it("igual a si mesmo, em qualquer ordem, não muda nada", () => {
    const outro = base();
    outro.origens.reverse();
    outro.formatos[0].origem = "CEDIDA";
    expect(compararModelos(base(), outro)).toEqual([]);
  });

  it("lista o que entra, muda, sai ou é só desativado", () => {
    const novo = base();
    novo.aparencia.instituicao = "";
    novo.aparencia.logo = null;
    novo.origens = [
      { nome: "Própria", cobraSerie: false, padrao: true, ativo: true },
      { nome: "Alugada", cobraSerie: true, padrao: false, ativo: true },
    ];
    novo.formatos = [];
    const textos = (uso: boolean) => compararModelos(base(), novo, () => uso).map((m) => m.texto);
    expect(textos(false)).toEqual([
      "Instituição: Prefeitura → em branco",
      "Tira a logo",
      'Muda "Própria" (cobra nº de série: sim → não)',
      'Entra "Alugada" (cobra nº de série: sim; padrão: não; ativa: sim)',
      'Sai "Cedida"',
      'Sai "Plaqueta"',
    ]);
    expect(textos(true)).toContain('Desativa "Cedida", que continua nos bens que já a usam');
  });

  it("as regras previstas mantêm os ids das origens que ficam", () => {
    const [propria, cedida] = [PROPRIA, CEDIDA].map((id) => REGRAS.origens.find((o) => o.id === id)!.nome);
    const m = base();
    m.origens = [{ nome: propria.toUpperCase(), cobraSerie: true, padrao: true, ativo: true }];
    m.formatos[0].origem = propria;
    const r = regrasComModelo(REGRAS, m);
    expect(r.origens.find((o) => o.id === CEDIDA)).toMatchObject({ nome: cedida, ativo: false, padrao: false });
    expect(conferirNumero("PM-00001", PROPRIA, r.formatos).ok).toBe(true);
    expect(conferirNumero("77000000090001", PROPRIA, r.formatos).ok).toBe(false);
  });
});
