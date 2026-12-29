// Importação gravando de verdade no banco de teste (<banco>_teste).
import { count, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { criarBd } from "@/db/conexao";
import { auditoria, bemNumeros, bens, computadorMonitores, importacaoLinhas, usuarios } from "@/db/schema";
import { ErroImportacao, executarImportacao, hashDoArquivo } from "@/lib/importacao/executar";
import { bensDoPlanoParaPendencias, existentesDe } from "@/lib/importacao/planejar";
import { detectarPendencias } from "@/lib/pendencias";
import { bensParaPendencias, pendenciasDoBanco } from "@/lib/pendencias-bd";
import { planejarSugeridas, planilhaExemplo } from "./apoio/planilha-exemplo";
import type { Regras } from "@/lib/regras";
import { lerRegras } from "@/lib/regras-bd";

const url = inject("urlBancoTeste");

describe.skipIf(!url)("importação no banco", () => {
  const { bd, conexao } = url ? criarBd(url, 2) : ({} as ReturnType<typeof criarBd>);
  let regras: Regras;
  let bytes: Uint8Array;
  let usuarioId: string;
  let importacaoId: string;

  beforeAll(async () => {
    regras = await lerRegras(bd);
    bytes = await planilhaExemplo();
    const [u] = await bd
      .insert(usuarios)
      .values({ nome: "Teste", login: `teste-${Date.now()}`, senhaHash: "x", perfil: "administrador" })
      .returning({ id: usuarios.id });
    usuarioId = u.id;
    const plano = await planejarSugeridas(bytes, regras);
    ({ importacaoId } = await executarImportacao(
      bd,
      plano,
      { nome: "exemplo.xlsx", hash: hashDoArquivo(bytes) },
      { usuarioId, ip: "127.0.0.1" },
    ));
  });
  afterAll(async () => conexao?.end());

  it("grava um bem por linha, com código interno e rastreio da linha", async () => {
    const lista = await bd.select().from(bens).where(eq(bens.importacaoId, importacaoId));
    expect(lista).toHaveLength(18);
    expect(new Set(lista.map((b) => b.codigo)).size).toBe(18);
    expect(lista.every((b) => /^BEM-\d{6}$/.test(b.codigo))).toBe(true);
    const [{ n }] = await bd
      .select({ n: count() })
      .from(importacaoLinhas)
      .where(eq(importacaoLinhas.importacaoId, importacaoId));
    expect(n).toBe(18);
  });

  it("guarda números como texto, sem mexer nos zeros", async () => {
    const nums = (await bd.select({ numero: bemNumeros.numero }).from(bemNumeros)).map((x) => x.numero);
    expect(nums).toContain("009902");
    expect(nums).toContain("009903/S");
    expect(nums).toContain("770000000090002"); // fora do padrão, como veio
  });

  it("guarda o valor original do monitor e liga só o que bate", async () => {
    const links = await bd.select().from(computadorMonitores);
    expect(links.map((l) => l.valorOriginal).sort()).toEqual(["7700000000", "77000000090004", "77000000090006", "X"]);
    expect(links.filter((l) => l.monitorId)).toHaveLength(1);
  });

  it("registra a importação na auditoria", async () => {
    const [a] = await bd.select().from(auditoria).where(eq(auditoria.entidadeId, importacaoId));
    expect(a).toMatchObject({ acao: "importar", usuarioId, ip: "127.0.0.1" });
  });

  it("as pendências do banco são as mesmas da prévia", async () => {
    const plano = await planejarSugeridas(bytes, regras);
    const tipos = (l: { tipo: string }[]) => l.map((p) => p.tipo).sort();
    expect(tipos(await pendenciasDoBanco(bd))).toEqual(tipos(detectarPendencias(bensDoPlanoParaPendencias(plano), regras)));
  });

  it("recusa importar a mesma tabela do mesmo arquivo de novo", async () => {
    const plano = await planejarSugeridas(bytes, regras);
    await expect(
      executarImportacao(bd, plano, { nome: "de-novo.xlsx", hash: hashDoArquivo(bytes) }, { usuarioId }),
    ).rejects.toThrow(/já foi importada antes/);
  });

  it("deixa de fora o que já está no sistema; sem número nem série, entra", async () => {
    const plano = await planejarSugeridas(bytes, regras, existentesDe(await bensParaPendencias(bd), []));
    expect(plano.bens.map((b) => b.ref)).toEqual(["Inventário:4"]);
    expect(plano.jaExistentes).toHaveLength(17);
  });

  it("recusa importação sem nenhum bem novo", async () => {
    const plano = { ...(await planejarSugeridas(bytes, regras)), bens: [] };
    await expect(executarImportacao(bd, plano, { nome: "x.xlsx", hash: "outro" }, { usuarioId })).rejects.toBeInstanceOf(ErroImportacao);
  });
});
