// Vínculo computador ↔ monitor no banco de teste.
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { criarBd } from "@/db/conexao";
import { bemNumeros, bens, categorias, computadores, computadorMonitores } from "@/db/schema";
import { buscarNumero } from "@/lib/busca-numero";
import { ligarMonitor, resolverMonitores } from "@/lib/monitores";
import { origemPadrao } from "@/lib/regras";
import { lerRegras } from "@/lib/regras-bd";

const url = inject("urlBancoTeste");

describe.skipIf(!url)("monitores", () => {
  const { bd, conexao } = url ? criarBd(url, 2) : ({} as ReturnType<typeof criarBd>);
  let origemId: string;
  let catPc: string;
  let catMonitor: string;

  const novo = async (categoriaId: string, numero?: string) => {
    const [b] = await bd.insert(bens).values({ descricao: "x", categoriaId, origemId }).returning({ id: bens.id, codigo: bens.codigo });
    if (numero) await bd.insert(bemNumeros).values({ bemId: b.id, numero, tipo: "principal" });
    return b;
  };
  const vinculos = (pcId: string) =>
    bd
      .select({ id: computadorMonitores.id, monitorId: computadorMonitores.monitorId, valorOriginal: computadorMonitores.valorOriginal })
      .from(computadorMonitores)
      .where(eq(computadorMonitores.computadorId, pcId));

  beforeAll(async () => {
    origemId = origemPadrao((await lerRegras(bd)).origens).id;
    const criar = async (nome: string, tipo: "computador" | "monitor") =>
      (await bd.insert(categorias).values({ nome, tipo }).returning({ id: categorias.id }))[0].id;
    catPc = await criar("Estações de teste", "computador");
    catMonitor = await criar("Telas de teste", "monitor");
  });
  // Limpa o que criou: outros testes contam tudo o que está no banco.
  afterAll(async () => {
    await bd.delete(bens).where(inArray(bens.categoriaId, [catPc, catMonitor]));
    await bd.delete(categorias).where(inArray(categorias.id, [catPc, catMonitor]));
    await conexao.end();
  });

  it("liga por número ou código, e guarda sem vínculo o que não existe", async () => {
    const a = await novo(catMonitor, "77000000080001");
    const b = await novo(catMonitor);
    expect(await resolverMonitores(bd, ["77000000080001", b.codigo, "77000000080999"])).toEqual([
      { monitorId: a.id, valorOriginal: "77000000080001" },
      { monitorId: b.id, valorOriginal: b.codigo },
      { monitorId: null, valorOriginal: "77000000080999" },
    ]);
  });

  it("número repetido não é ligado, a não ser que já estivesse", async () => {
    const a = await novo(catMonitor, "77000000080002");
    await novo(catMonitor, "77000000080002");
    expect((await resolverMonitores(bd, ["77000000080002"]))[0].monitorId).toBeNull();
    expect((await resolverMonitores(bd, ["77000000080002"], [a.id]))[0].monitorId).toBe(a.id);
  });

  it("cadastrar o monitor depois liga sozinho ao computador que citava o número", async () => {
    const pc = await novo(catPc);
    await bd.insert(computadores).values({ bemId: pc.id, temMonitor: true });
    await bd.insert(computadorMonitores).values({ computadorId: pc.id, valorOriginal: "77000000080003" });
    const m = await novo(catMonitor, "77000000080003");
    expect(await ligarMonitor(bd, m.id, ["77000000080003"])).toEqual([pc.id]);
    expect((await vinculos(pc.id)).map((v) => v.monitorId)).toEqual([m.id]);
  });

  it("busca ao digitar: mostra quem usa o número e o computador ligado, menos o próprio", async () => {
    const pc = await novo(catPc);
    const outro = await novo(catPc);
    const m = await novo(catMonitor, "77000000080005");
    await bd.insert(computadores).values([{ bemId: pc.id, nomeRede: "PCTESTE05" }, { bemId: outro.id }]);
    await bd.insert(computadorMonitores).values([
      { computadorId: pc.id, monitorId: m.id },
      { computadorId: outro.id, valorOriginal: "77000000080006" },
    ]);
    const exato = await buscarNumero(bd, " 77000000080005 ");
    expect(exato.bens).toMatchObject([{ id: m.id, exato: true, tipo: "monitor", usadoPor: [{ id: pc.id, nome: "PCTESTE05" }] }]);
    expect((await buscarNumero(bd, "77000000080005", [pc.id])).bens[0].usadoPor).toEqual([]);
    expect((await buscarNumero(bd, "77000000080005", [m.id])).bens).toEqual([]);
    expect((await buscarNumero(bd, "080005")).bens).toMatchObject([{ id: m.id, exato: false }]);
    expect((await buscarNumero(bd, m.codigo.toLowerCase())).bens).toMatchObject([{ id: m.id, exato: true }]);
    expect(await buscarNumero(bd, "77000000080006")).toEqual({ bens: [], citadoPor: [{ id: outro.id, nome: outro.codigo }] });
    expect(await buscarNumero(bd, "%%%")).toEqual({ bens: [], citadoPor: [] });
  });

  it("cadastrar a partir da ficha resolve o vínculo pedido, sem duplicar", async () => {
    const pc = await novo(catPc);
    await bd.insert(computadores).values({ bemId: pc.id });
    const [v] = await bd.insert(computadorMonitores).values({ computadorId: pc.id, valorOriginal: "X" }).returning({ id: computadorMonitores.id });
    const m = await novo(catMonitor, "77000000080004");
    expect(await ligarMonitor(bd, m.id, ["77000000080004"], { computadorId: pc.id, vinculoId: v.id })).toEqual([pc.id]);
    expect(await vinculos(pc.id)).toEqual([{ id: v.id, monitorId: m.id, valorOriginal: "X" }]);
    const [c] = await bd.select().from(computadores).where(eq(computadores.bemId, pc.id));
    expect(c.temMonitor).toBe(true);
  });
});
