import { describe, expect, it } from "vitest";
import { bensDoPlanoParaPendencias } from "@/lib/importacao/planejar";
import { abrirPlanilha, ErroPlanilha } from "@/lib/importacao/planilha";
import { detectarPendencias } from "@/lib/pendencias";
import { planejarSugeridas, planilhaExemplo } from "./apoio/planilha-exemplo";

async function plano() {
  return planejarSugeridas(await planilhaExemplo());
}
const porRef = async () => new Map((await plano()).bens.map((b) => [b.ref, b]));

describe("leitura da planilha", () => {
  it("lê as quatro abas e ignora Resumo e Pendências", async () => {
    const p = await plano();
    expect(p.abas).toEqual([
      { aba: "Inventário", bens: 7 },
      { aba: "Computadores", bens: 5 },
      { aba: "Telas Secundárias", bens: 3 },
      { aba: "Sebrae", bens: 3 },
    ]);
    expect(p.abasIgnoradas).toEqual(["Resumo", "Pendências"]);
  });

  it("recusa arquivo que não é xlsx", async () => {
    await expect(abrirPlanilha(new TextEncoder().encode("não sou planilha"))).rejects.toBeInstanceOf(ErroPlanilha);
  });
});

describe("importação como está", () => {
  it("guarda os números como texto, com zeros à esquerda", async () => {
    const b = await porRef();
    expect(b.get("Inventário:5")!.numeros).toEqual([{ numero: "009902", tipo: "principal", formato: "antigo" }]);
    expect(b.get("Inventário:7")!.numeros[0]).toMatchObject({ numero: "009903/S", formato: "sufixo_s" });
    expect(b.get("Sebrae:2")!.numeros[0]).toMatchObject({ numero: "9901", formato: "sebrae" });
  });

  it("separa número principal e secundários sem corrigir o fora do padrão", async () => {
    const b = (await porRef()).get("Inventário:3")!;
    expect(b.numeros).toEqual([
      { numero: "770000000090002", tipo: "principal", formato: "fora_padrao" },
      { numero: "009901", tipo: "secundario", formato: "antigo" },
    ]);
  });

  it("SEM PATRIMÔNIO vira bem sem número", async () => {
    expect((await porRef()).get("Inventário:4")!.numeros).toEqual([]);
  });

  it("anota o que não dá para gravar literalmente", async () => {
    const b = await porRef();
    const manutencao = b.get("Inventário:2")!;
    expect(manutencao.status).toBe("em_manutencao");
    expect(manutencao.conservacao).toBeNull();
    expect(manutencao.observacoes.join()).toMatch(/Em manutenção/);

    const semLocal = b.get("Inventário:6")!;
    expect(semLocal.local).toBeNull();
    expect(semLocal.observacoes.join()).toMatch(/NÃO INFORMADO/);

    expect(b.get("Sebrae:4")!.observacoes.join()).toMatch(/gravado como número/);
  });

  it("liga o monitor só quando o número bate com um único monitor", async () => {
    const b = await porRef();
    expect(b.get("Computadores:2")!.computador!.monitores).toEqual([
      { monitorRef: "Telas Secundárias:2", valorOriginal: "77000000090006" },
    ]);
    // "X", incompleto e ambíguo (90004 está no Inventário e nas Telas) ficam sem vínculo.
    for (const ref of ["Computadores:4", "Computadores:5", "Computadores:6"]) {
      expect(b.get(ref)!.computador!.monitores[0].monitorRef).toBeNull();
    }
    expect(b.get("Computadores:3")!.computador!.monitores).toEqual([]);
  });

  it("cria setores, locais e categorias sem repetir", async () => {
    const p = await plano();
    expect(p.setores).toEqual(["ATENDIMENTO", "JURÍDICO"]);
    expect(p.locais).toEqual(["Sala GTI"]);
    expect(p.categorias).toContain("Monitores");
    expect(p.categorias.filter((c) => c === "Computadores")).toHaveLength(1);
  });
});

describe("pendências da prévia", () => {
  it("encontra os problemas da planilha de exemplo", async () => {
    const pend = detectarPendencias(bensDoPlanoParaPendencias(await plano()));
    const de = (tipo: string) => pend.filter((p) => p.tipo === tipo);

    expect(de("numero_repetido").map((p) => p.numero).sort()).toEqual(["77000000090001", "77000000090004"]);
    expect(de("numero_fora_padrao").map((p) => p.numero)).toEqual(["770000000090002"]);
    expect(de("numero_fora_padrao")[0].sugestao).toMatch(/77000000090002/);
    expect(de("sem_patrimonio")).toHaveLength(3); // monitor, PCTESTE04, tela
    expect(de("computador_sem_licenca").map((p) => p.bemIds[0])).toEqual(["Computadores:5"]);
    // Inventário e Sebrae não têm coluna de série; os computadores delas também são cobrados.
    expect(de("computador_sem_serie").map((p) => p.bemIds[0])).toEqual([
      "Inventário:2",
      "Inventário:3",
      "Computadores:3",
      "Sebrae:2",
      "Sebrae:4",
    ]);
    expect(de("computador_monitor_nao_informado").map((p) => p.bemIds[0])).toContain("Computadores:3");
    expect(de("computador_sem_monitor")).toEqual([]);
    expect(de("sem_setor")).toHaveLength(10); // Inventário e Sebrae não têm coluna de setor
    expect(de("sem_conservacao").map((p) => p.bemIds[0])).toContain("Inventário:2");
    expect(de("monitor_nao_identificado").map((p) => p.bemIds[0])).toEqual(["Computadores:4"]);
    expect(de("monitor_nao_encontrado").map((p) => p.numero)).toEqual(["7700000000"]);
    expect(de("monitor_ambiguo").map((p) => p.numero)).toEqual(["77000000090004"]);
    // Microfone "NÃO INFORMADO" + todos os bens das abas sem coluna de local.
    expect(de("sem_localizacao").map((p) => p.bemIds[0])).toContain("Inventário:6");
  });
});
