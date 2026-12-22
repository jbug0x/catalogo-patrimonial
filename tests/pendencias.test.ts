import { describe, expect, it } from "vitest";
import { tipoCategoriaPeloNome } from "@/lib/patrimonio";
import { detectarPendencias, type BemParaPendencias } from "@/lib/pendencias";

const completo = (extra: Partial<BemParaPendencias> = {}): BemParaPendencias => ({
  id: "a",
  rotulo: "Frigobar",
  categoria: "Eletrodomésticos",
  tipo: "geral",
  origem: "procon",
  status: "ativo",
  numSerie: "S1",
  semPatrimonio: false,
  temLocal: true,
  temSetor: true,
  temConservacao: true,
  numeros: [{ numero: "77000000090001", tipo: "principal", formato: "padrao" }],
  computador: null,
  ...extra,
});
const pc = (c: Partial<NonNullable<BemParaPendencias["computador"]>> = {}, extra: Partial<BemParaPendencias> = {}) =>
  completo({
    tipo: "computador",
    categoria: "Desktop",
    computador: { nomeRede: "PC", licenca: "x", temMonitor: false, monitorMesmoPatrimonio: false, monitorSemPatrimonio: false, monitores: [], ...c },
    ...extra,
  });
const tipos = (...bens: BemParaPendencias[]) => detectarPendencias(bens).map((p) => p.tipo);

describe("regras de pendência", () => {
  it("bem completo não tem pendência", () => {
    expect(tipos(completo())).toEqual([]);
    expect(tipos(pc())).toEqual([]);
  });

  it("aponta cada dado obrigatório que falta", () => {
    expect(tipos(completo({ numeros: [], numSerie: null, temSetor: false, temLocal: false, temConservacao: false })).sort()).toEqual(
      ["sem_conservacao", "sem_localizacao", "sem_patrimonio", "sem_setor"],
    );
  });

  it("bem marcado como sem patrimônio não é cobrado", () => {
    expect(tipos(completo({ numeros: [] }))).toEqual(["sem_patrimonio"]);
    expect(tipos(completo({ numeros: [], semPatrimonio: true }))).toEqual([]);
  });

  it("monitor com o mesmo patrimônio do computador não é cobrado nem conta como repetido", () => {
    const comMesmo = pc({ temMonitor: true, monitorMesmoPatrimonio: true });
    const monitor = (id: string) => completo({ id, tipo: "monitor", numSerie: id });
    expect(tipos(comMesmo)).toEqual([]);
    expect(tipos(comMesmo, monitor("m1"))).toEqual([]);
    expect(tipos(comMesmo, monitor("m1"), monitor("m2"))).toEqual(["numero_repetido"]);
    expect(tipos(pc(), monitor("m1"))).toEqual(["numero_repetido"]);
  });

  it("monitor sem plaqueta não é cobrado", () => {
    expect(tipos(pc({ temMonitor: true, monitorSemPatrimonio: true }))).toEqual([]);
  });

  it("bem do Sebrae não precisa de série", () => {
    const monitor = completo({ id: "m", tipo: "monitor", numSerie: null });
    expect(tipos({ ...pc(), numSerie: null, origem: "sebrae" })).toEqual([]);
    expect(tipos({ ...monitor, origem: "sebrae" })).toEqual([]);
    expect(tipos({ ...pc(), numSerie: null, origem: "procon" })).toEqual(["computador_sem_serie"]);
    expect(tipos({ ...monitor, origem: "procon" })).toEqual(["sem_serie"]);
  });

  it("só cobra série de computador e monitor", () => {
    expect(tipos(completo({ numSerie: null }))).toEqual([]);
    expect(tipos(completo({ tipo: "monitor", numSerie: null }))).toEqual(["sem_serie"]);
    expect(tipos(pc({}, { numSerie: null }))).toEqual(["computador_sem_serie"]);
  });

  it("outro código vale no lugar da série do monitor, mas não do computador", () => {
    const numeros: BemParaPendencias["numeros"] = [
      { numero: "77000000090001", tipo: "principal", formato: "padrao" },
      { numero: "009901", tipo: "secundario", formato: "antigo" },
    ];
    expect(tipos(completo({ tipo: "monitor", numSerie: null, numeros }))).toEqual([]);
    expect(tipos(pc({}, { numSerie: null, numeros }))).toEqual(["computador_sem_serie"]);
  });

  it("só com outro código, continua sem patrimônio", () => {
    expect(tipos(completo({ numeros: [{ numero: "009901", tipo: "secundario", formato: "antigo" }] }))).toEqual(["sem_patrimonio"]);
  });

  it("computador precisa dizer se tem monitor, e cadastrá-lo se tiver", () => {
    expect(tipos(pc({ temMonitor: null }))).toEqual(["computador_monitor_nao_informado"]);
    expect(tipos(pc({ temMonitor: true }))).toEqual(["computador_sem_monitor"]);
    expect(tipos(pc({ temMonitor: true, monitores: [{ monitorId: null, valorOriginal: "77000000090099" }] }))).toEqual([
      "monitor_nao_encontrado",
    ]);
    const monitor = completo({ id: "m", tipo: "monitor", numSerie: "S2", numeros: [{ numero: "77000000090006", tipo: "principal", formato: "padrao" }] });
    expect(tipos(pc({ temMonitor: true, monitores: [{ monitorId: "m", valorOriginal: null }] }), monitor)).toEqual([]);
  });

  it("licença só é cobrada de computador que está na rede", () => {
    expect(tipos(pc({ licenca: null }))).toEqual(["computador_sem_licenca"]);
    expect(tipos(pc({ licenca: null, nomeRede: null }))).toEqual([]);
  });

  it("sinaliza número e série repetidos uma vez, citando os dois bens", () => {
    const p = detectarPendencias([completo(), completo({ id: "b", numSerie: "s1" })]);
    expect(p.map((x) => [x.tipo, x.bemIds])).toEqual([
      ["numero_repetido", ["a", "b"]],
      ["serie_repetida", ["a", "b"]],
    ]);
  });

  it("bem baixado não é cobrado do que falta", () => {
    expect(tipos(completo({ status: "baixado", temSetor: false, numSerie: null }))).toEqual([]);
  });

  it("adivinha o tipo da categoria pelo nome", () => {
    expect(["Computadores", "Desktop", "Notebook"].map(tipoCategoriaPeloNome)).toEqual(["computador", "computador", "computador"]);
    expect(["Monitores", "Tela"].map(tipoCategoriaPeloNome)).toEqual(["monitor", "monitor"]);
    expect(["Impressoras", "Mobiliário", null].map(tipoCategoriaPeloNome)).toEqual(["geral", "geral", "geral"]);
  });
});
