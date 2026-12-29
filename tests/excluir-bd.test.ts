// Exclusão de bens no banco de teste.
import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { criarBd } from "@/db/conexao";
import { auditoria, bemNumeros, bens, categorias, computadores, computadorMonitores, fotosBem, movimentacoes, usuarios } from "@/db/schema";
import { excluirBem } from "@/lib/excluir";
import { origemPadrao } from "@/lib/regras";
import { lerRegras } from "@/lib/regras-bd";

const url = inject("urlBancoTeste");

describe.skipIf(!url)("excluir bem", () => {
  const { bd, conexao } = url ? criarBd(url, 2) : ({} as ReturnType<typeof criarBd>);
  const n = Date.now();
  let origemId: string;
  let usuarioId: string, catPc: string, catMonitor: string;
  const excluir = (id: string) => excluirBem(bd, id, "Cadastrado por engano", { usuarioId, ip: null });
  const novo = async (categoriaId: string, numero?: string) => {
    const [b] = await bd.insert(bens).values({ descricao: "x", categoriaId, origemId }).returning({ id: bens.id, codigo: bens.codigo });
    if (numero) await bd.insert(bemNumeros).values({ bemId: b.id, numero, tipo: "principal" });
    return b;
  };
  const pcCom = async (...monitores: { monitorId: string | null; valorOriginal: string | null }[]) => {
    const pc = await novo(catPc);
    await bd.insert(computadores).values({ bemId: pc.id, temMonitor: true });
    await bd.insert(computadorMonitores).values(monitores.map((m) => ({ computadorId: pc.id, ...m })));
    return pc;
  };
  const vinculos = (pcId: string) =>
    bd
      .select({ monitorId: computadorMonitores.monitorId, valorOriginal: computadorMonitores.valorOriginal })
      .from(computadorMonitores)
      .where(eq(computadorMonitores.computadorId, pcId));

  beforeAll(async () => {
    origemId = origemPadrao((await lerRegras(bd)).origens).id;
    const id = async (q: Promise<{ id: string }[]>) => (await q)[0].id;
    usuarioId = await id(bd.insert(usuarios).values({ nome: "Excluir", login: `excluir-${n}`, senhaHash: "x" }).returning({ id: usuarios.id }));
    catPc = await id(bd.insert(categorias).values({ nome: `pc excluir ${n}`, tipo: "computador" }).returning({ id: categorias.id }));
    catMonitor = await id(bd.insert(categorias).values({ nome: `tela excluir ${n}`, tipo: "monitor" }).returning({ id: categorias.id }));
  });
  afterAll(async () => {
    await bd.delete(bens).where(inArray(bens.categoriaId, [catPc, catMonitor]));
    await bd.delete(categorias).where(inArray(categorias.id, [catPc, catMonitor]));
    await conexao.end();
  });

  it("apaga tudo do bem, só dele, e guarda o retrato com o motivo", async () => {
    const outro = await novo(catPc, "77000000070001");
    const m = await novo(catMonitor, "77000000070002");
    const pc = await pcCom({ monitorId: m.id, valorOriginal: null });
    await bd.insert(bemNumeros).values({ bemId: pc.id, numero: "77000000070003", tipo: "principal" });
    await bd.insert(fotosBem).values({ bemId: pc.id, chave: `fotos/${n}.jpg`, chaveMiniatura: `fotos/${n}-mini.jpg` });
    await bd.insert(movimentacoes).values({ bemId: pc.id, motivo: "x" });

    expect(await excluir(pc.id)).toEqual({ codigo: pc.codigo, arquivos: [`fotos/${n}.jpg`, `fotos/${n}-mini.jpg`] });
    expect(await bd.select().from(bens).where(eq(bens.id, pc.id))).toEqual([]);
    expect(await bd.select().from(bemNumeros).where(eq(bemNumeros.bemId, pc.id))).toEqual([]);
    expect(await vinculos(pc.id)).toEqual([]);
    expect(await bd.select().from(bens).where(inArray(bens.id, [outro.id, m.id]))).toHaveLength(2);
    const [a] = await bd.select().from(auditoria).where(and(eq(auditoria.entidadeId, pc.id), eq(auditoria.acao, "excluir")));
    expect(a).toMatchObject({
      usuarioId,
      antes: { Código: pc.codigo, Patrimônio: "77000000070003", Monitores: ["77000000070002"], Fotos: 1, Movimentações: 1 },
      depois: { Motivo: "Cadastrado por engano" },
    });
    expect(await excluir(pc.id)).toBeNull();
  });

  it("monitor excluído: o computador continua citando o número", async () => {
    const m = await novo(catMonitor, "77000000070010");
    const pc = await pcCom({ monitorId: m.id, valorOriginal: null });
    await excluir(m.id);
    expect(await vinculos(pc.id)).toEqual([{ monitorId: null, valorOriginal: "77000000070010" }]);
  });

  it("monitor repetido: o vínculo passa para o que ficou, sem duplicar", async () => {
    const fica = await novo(catMonitor, "77000000070020");
    const errado = await novo(catMonitor, "77000000070020");
    const pc = await pcCom({ monitorId: errado.id, valorOriginal: "77000000070020" });
    const pcNosDois = await pcCom({ monitorId: errado.id, valorOriginal: null }, { monitorId: fica.id, valorOriginal: null });
    await excluir(errado.id);
    expect((await vinculos(pc.id)).map((v) => v.monitorId)).toEqual([fica.id]);
    expect((await vinculos(pcNosDois.id)).map((v) => v.monitorId)).toEqual([fica.id]);
  });
});
