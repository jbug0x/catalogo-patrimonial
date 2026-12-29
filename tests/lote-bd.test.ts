// Preenchimento em lote no banco de teste.
import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from "vitest";
import { criarBd } from "@/db/conexao";
import { auditoria, bemNumeros, bens, categorias, computadores, computadorMonitores, locais, movimentacoes, setores, usuarios } from "@/db/schema";
import { aplicarLote, ErroLote, type MudancasLote } from "@/lib/lote";
import { origemPadrao } from "@/lib/regras";
import { lerRegras } from "@/lib/regras-bd";

const url = inject("urlBancoTeste");

describe.skipIf(!url)("preenchimento em lote", () => {
  const { bd, conexao } = url ? criarBd(url, 2) : ({} as ReturnType<typeof criarBd>);
  const n = Date.now();
  let origemId: string;
  let usuarioId: string, catPc: string, catGeral: string, l1: string, l2: string, s1: string;
  let vazio: string, cheio: string, pc: string, pcComMonitor: string;
  const nada: MudancasLote = { localId: null, setorId: null, conservacao: null, status: null, temMonitor: null, semPatrimonio: false, motivo: "Lote", soVazios: true };
  const aplicar = (ids: string[], m: Partial<MudancasLote>) => aplicarLote(bd, ids, { ...nada, ...m }, { usuarioId, ip: null });
  const ler = async (id: string) => (await bd.select().from(bens).where(eq(bens.id, id)))[0];
  const movs = (id: string) => bd.select().from(movimentacoes).where(eq(movimentacoes.bemId, id));
  const temMonitor = async (id: string) =>
    (await bd.select().from(computadores).where(eq(computadores.bemId, id)))[0]?.temMonitor ?? null;

  const limparBens = () => bd.delete(bens).where(inArray(bens.categoriaId, [catPc, catGeral]));

  beforeAll(async () => {
    origemId = origemPadrao((await lerRegras(bd)).origens).id;
    const id = async (q: Promise<{ id: string }[]>) => (await q)[0].id;
    usuarioId = await id(bd.insert(usuarios).values({ nome: "Lote", login: `lote-${n}`, senhaHash: "x" }).returning({ id: usuarios.id }));
    catPc = await id(bd.insert(categorias).values({ nome: `pc ${n}`, tipo: "computador" }).returning({ id: categorias.id }));
    catGeral = await id(bd.insert(categorias).values({ nome: `geral ${n}` }).returning({ id: categorias.id }));
    l1 = await id(bd.insert(locais).values({ nome: `l1 ${n}` }).returning({ id: locais.id }));
    l2 = await id(bd.insert(locais).values({ nome: `l2 ${n}` }).returning({ id: locais.id }));
    s1 = await id(bd.insert(setores).values({ nome: `s1 ${n}` }).returning({ id: setores.id }));
  });
  beforeEach(async () => {
    await limparBens();
    const novo = async (v: Partial<typeof bens.$inferInsert>) =>
      (await bd.insert(bens).values({ descricao: "x", origemId, categoriaId: catGeral, ...v }).returning({ id: bens.id }))[0].id;
    vazio = await novo({});
    cheio = await novo({ localId: l1, conservacao: "ruim" });
    pc = await novo({ categoriaId: catPc });
    pcComMonitor = await novo({ categoriaId: catPc });
    await bd.insert(computadores).values({ bemId: pcComMonitor });
    await bd.insert(computadorMonitores).values({ computadorId: pcComMonitor, valorOriginal: "X" });
  });
  afterAll(async () => {
    await limparBens();
    await bd.delete(categorias).where(inArray(categorias.id, [catPc, catGeral]));
    await bd.delete(locais).where(inArray(locais.id, [l1, l2]));
    await bd.delete(setores).where(eq(setores.id, s1));
    await conexao.end();
  });

  it("por padrão só preenche o que está em branco, campo a campo", async () => {
    const r = await aplicar([vazio, cheio], { localId: l2, setorId: s1, conservacao: "bom" });
    expect(r).toEqual({ alterados: 2, iguais: 0 });
    expect(await ler(vazio)).toMatchObject({ localId: l2, setorId: s1, conservacao: "bom", atualizadoPor: usuarioId });
    // O que já tinha local e conservação só ganhou o setor.
    expect(await ler(cheio)).toMatchObject({ localId: l1, setorId: s1, conservacao: "ruim" });
    expect((await movs(cheio))[0]).toMatchObject({ deLocalId: l1, paraLocalId: l1, deSetorId: null, paraSetorId: s1, motivo: "Lote" });
  });

  it("substitui quando pedido, e não registra o que não mudou", async () => {
    expect(await aplicar([cheio], { localId: l1 })).toEqual({ alterados: 0, iguais: 1 });
    expect(await movs(cheio)).toEqual([]);
    expect(await aplicar([cheio], { localId: l2, soVazios: false })).toEqual({ alterados: 1, iguais: 0 });
    expect((await movs(cheio))[0]).toMatchObject({ deLocalId: l1, paraLocalId: l2 });
  });

  it("registra a auditoria de cada bem com antes e depois", async () => {
    await aplicar([vazio, cheio], { conservacao: "otimo", soVazios: false });
    const [a] = await bd.select().from(auditoria).where(and(eq(auditoria.entidadeId, cheio), eq(auditoria.acao, "editar")));
    expect(a).toMatchObject({ usuarioId, antes: { Conservação: "Ruim" }, depois: { Conservação: "Ótimo" } });
    expect(await movs(cheio)).toEqual([]); // conservação não é movimentação
  });

  it("status: troca mesmo sem Substituir, com histórico, e não mexe no resto", async () => {
    await bd.update(bens).set({ status: "guardado" }).where(eq(bens.id, vazio));
    expect(await aplicar([vazio, cheio, pc], { status: "guardado" })).toEqual({ alterados: 2, iguais: 1 });
    expect(await ler(cheio)).toMatchObject({ status: "guardado", localId: l1, conservacao: "ruim", atualizadoPor: usuarioId });
    const [a] = await bd.select().from(auditoria).where(eq(auditoria.entidadeId, cheio));
    expect(a).toMatchObject({ acao: "editar", antes: { Status: "Ativo" }, depois: { Status: "Guardado" } });
    expect(await movs(cheio)).toEqual([]);
    await aplicar([cheio], { conservacao: "bom", soVazios: false });
    expect((await ler(cheio)).status).toBe("guardado");
  });

  it("monitor: vale só para computador e nunca mexe em quem já tem monitor citado", async () => {
    const r = await aplicar([vazio, pc, pcComMonitor], { temMonitor: false, soVazios: false });
    expect(r).toEqual({ alterados: 1, iguais: 2 });
    expect(await temMonitor(pc)).toBe(false);
    expect(await temMonitor(pcComMonitor)).toBeNull();
  });

  it("monitor com o mesmo patrimônio: troca o \"X\", mas não quem cita um número", async () => {
    const linha = async (id: string) => (await bd.select().from(computadores).where(eq(computadores.bemId, id)))[0];
    const citados = () => bd.select().from(computadorMonitores).where(eq(computadorMonitores.computadorId, pcComMonitor));
    expect(await aplicar([vazio, pc, pcComMonitor], { temMonitor: "mesmo" })).toEqual({ alterados: 2, iguais: 1 });
    expect(await linha(pcComMonitor)).toMatchObject({ temMonitor: true, monitorMesmoPatrimonio: true });
    expect(await citados()).toEqual([]);
    expect(await aplicar([pc], { temMonitor: "mesmo" })).toEqual({ alterados: 0, iguais: 1 });
    // Trocar uma resposta completa por outra só com Substituir.
    expect(await aplicar([pc], { temMonitor: "sem" })).toEqual({ alterados: 0, iguais: 1 });
    expect(await aplicar([pc], { temMonitor: "sem", soVazios: false })).toEqual({ alterados: 1, iguais: 0 });
    expect(await linha(pc)).toMatchObject({ temMonitor: true, monitorMesmoPatrimonio: false, monitorSemPatrimonio: true });
    await aplicar([pc], { temMonitor: false, soVazios: false });
    expect(await linha(pc)).toMatchObject({ temMonitor: false, monitorMesmoPatrimonio: false });

    await bd.update(computadores).set({ monitorMesmoPatrimonio: false }).where(eq(computadores.bemId, pcComMonitor));
    await bd.insert(computadorMonitores).values({ computadorId: pcComMonitor, valorOriginal: "77000000090099" });
    expect(await aplicar([pcComMonitor], { temMonitor: "mesmo", soVazios: false })).toEqual({ alterados: 0, iguais: 1 });
    expect(await citados()).toHaveLength(1);
  });

  it("sem patrimônio: marca só quem está sem número, com histórico", async () => {
    await bd.insert(bemNumeros).values({ bemId: cheio, numero: "009901", tipo: "principal" });
    await bd.insert(bemNumeros).values({ bemId: pc, numero: "009902", tipo: "secundario" });
    expect(await aplicar([vazio, cheio, pc], { semPatrimonio: true, soVazios: false })).toEqual({ alterados: 2, iguais: 1 });
    expect((await ler(vazio)).semPatrimonio).toBe(true);
    expect((await ler(pc)).semPatrimonio).toBe(true);
    expect((await ler(cheio)).semPatrimonio).toBe(false);
    const [a] = await bd.select().from(auditoria).where(eq(auditoria.entidadeId, vazio));
    expect(a.depois).toEqual({ "Sem patrimônio": "Sim" });
  });

  it("recusa local desativado sem gravar nada", async () => {
    await bd.update(locais).set({ ativo: false }).where(eq(locais.id, l2));
    await expect(aplicar([vazio], { localId: l2, conservacao: "bom" })).rejects.toBeInstanceOf(ErroLote);
    expect((await ler(vazio)).conservacao).toBeNull();
    await bd.update(locais).set({ ativo: true }).where(eq(locais.id, l2));
  });
});
