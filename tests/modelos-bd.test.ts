// Troca de modelos no banco de teste. No fim, volta à configuração de antes.
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { criarBd } from "@/db/conexao";
import { aparencia, auditoria, bens, formatosNumero, modelosConfiguracao, origens, usuarios } from "@/db/schema";
import { compararModelos, ErroModelo, NOME_ANTERIOR, type Modelo } from "@/lib/modelos";
import { guardarModelo, lerConfiguracaoAtual, listarModelos, usarModelo } from "@/lib/modelos-bd";

const url = inject("urlBancoTeste");

describe.skipIf(!url)("modelos no banco", () => {
  const { bd, conexao } = url ? criarBd(url, 2) : ({} as ReturnType<typeof criarBd>);
  const n = Date.now();
  const [usada, sobra, nova] = [`Usada ${n}`, `Sobra ${n}`, `Nova ${n}`];
  let autor: { usuarioId: string; ip: null };
  let inicial: Modelo;
  let bemId: string;
  const guardar = (nome: string, m: Modelo) => guardarModelo(bd, nome, m, autor, { renomear: false, acao: "criar" });

  beforeAll(async () => {
    const [u] = await bd.insert(usuarios).values({ nome: "Modelos", login: `modelos-${n}`, senhaHash: "x" }).returning({ id: usuarios.id });
    autor = { usuarioId: u.id, ip: null };
    inicial = await lerConfiguracaoAtual(bd);
    const [o] = await bd.insert(origens).values([{ nome: usada }, { nome: sobra }]).returning({ id: origens.id });
    const [b] = await bd.insert(bens).values({ descricao: "x", origemId: o.id }).returning({ id: bens.id });
    bemId = b.id;
  });
  afterAll(async () => {
    await bd.delete(bens).where(eq(bens.id, bemId));
    const volta = await guardar(`volta ${n}`, inicial);
    await usarModelo(bd, volta.id, autor);
    expect(compararModelos(inicial, await lerConfiguracaoAtual(bd))).toEqual([]);
    await bd.delete(modelosConfiguracao);
    await bd.delete(aparencia);
    await conexao.end();
  });

  it("troca tudo, desativa a origem em uso, remove a que sobra e guarda a anterior", async () => {
    const antes = await lerConfiguracaoAtual(bd);
    const modelo: Modelo = {
      aparencia: { ...antes.aparencia, instituicao: "Prefeitura", corPrincipal: "#112233" },
      origens: [{ nome: nova, cobraSerie: false, padrao: true, ativo: true }],
      formatos: [{ nome: `F ${n}`, prefixo: "A", tamanhoMin: 3, tamanhoMax: 3, aceitaLetras: false, sufixo: "", origem: nova.toUpperCase() }],
    };
    const { id } = await guardar(`m ${n}`, modelo);
    expect(await usarModelo(bd, id, autor)).toEqual({ nome: `m ${n}`, mudou: true });

    const linhas = await bd.select().from(origens).where(inArray(origens.nome, [usada, sobra, nova]));
    expect(linhas.find((o) => o.nome === usada)).toMatchObject({ ativo: false, padrao: false });
    expect(linhas.find((o) => o.nome === sobra)).toBeUndefined();
    expect(linhas.find((o) => o.nome === nova)).toMatchObject({ ativo: true, padrao: true, cobraSerie: false });
    expect(await bd.select({ o: formatosNumero.origemId }).from(formatosNumero)).toEqual([{ o: linhas.find((o) => o.nome === nova)!.id }]);
    const [b] = await bd.select({ origemId: bens.origemId }).from(bens).where(eq(bens.id, bemId));
    expect(b.origemId).toBe(linhas.find((o) => o.nome === usada)!.id);
    expect((await lerConfiguracaoAtual(bd)).aparencia).toEqual(modelo.aparencia);

    const anterior = (await listarModelos(bd)).find((m) => m.nome === NOME_ANTERIOR)!;
    expect(anterior.modelo).toEqual(antes);
    expect((await bd.select().from(auditoria).where(eq(auditoria.usuarioId, autor.usuarioId))).map((a) => a.acao)).toContain("usar");

    // De novo: nada muda e a anterior não é trocada.
    expect(await usarModelo(bd, id, autor)).toMatchObject({ mudou: false });
    // Voltar para a anterior desfaz a troca, e a que estava em uso vira a anterior.
    await usarModelo(bd, anterior.id, autor);
    expect(compararModelos(antes, await lerConfiguracaoAtual(bd))).toEqual([]);
    expect((await listarModelos(bd)).find((m) => m.nome === NOME_ANTERIOR)!.modelo.aparencia.instituicao).toBe("Prefeitura");
  });

  it("não aceita nome repetido nem o reservado, mas a importação renomeia", async () => {
    await guardar(`r ${n}`, inicial);
    await expect(guardar(`R ${n}`, inicial)).rejects.toThrow(ErroModelo);
    await expect(guardar(NOME_ANTERIOR, inicial)).rejects.toThrow(/usado pelo sistema/);
    expect((await guardarModelo(bd, `r ${n}`, inicial, autor, { renomear: true, acao: "importar" })).nome).toBe(`r ${n} (2)`);
  });

  it("modelo que não existe não faz nada", async () => {
    expect(await usarModelo(bd, "00000000-0000-4000-8000-000000000000", autor)).toBeNull();
  });
});
