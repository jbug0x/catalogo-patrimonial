import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ARTIGOS, GRUPOS } from "@/lib/ajuda/artigos";
import { buscar, CERTEZA, indexar, radical, responder } from "@/lib/ajuda/busca";
import { TIPOS_PENDENCIA } from "@/lib/pendencias";

const indice = indexar(ARTIGOS);
const melhor = (p: string) => buscar(p, indice)[0];

describe("manual", () => {
  it("ids únicos, relacionados que existem, grupos usados e links para telas de verdade", () => {
    const ids = ARTIGOS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of GRUPOS) expect(ARTIGOS.some((a) => a.grupo === g), g).toBe(true);
    for (const a of ARTIGOS) {
      expect(a.id).toMatch(/^[a-z0-9-]+$/);
      for (const v of a.veja ?? []) expect(ids.includes(v) && v !== a.id, `${a.id} > ${v}`).toBe(true);
      expect(Boolean(a.passos?.length || a.notas?.length), a.id).toBe(true);
      // Negrito sempre fechado.
      for (const t of [a.resumo, ...(a.passos ?? []), ...(a.notas ?? [])]) expect((t.match(/\*\*/g)?.length ?? 0) % 2, t).toBe(0);
      if (!a.ir) continue;
      const url = new URL(a.ir.href, "http://x");
      expect(existsSync(`src/app/(app)${url.pathname}/page.tsx`), a.ir.href).toBe(true);
      if (url.pathname === "/pendencias" && url.searchParams.has("tipo")) expect(TIPOS_PENDENCIA).toHaveProperty(url.searchParams.get("tipo")!);
      if (url.pathname.startsWith("/admin")) expect(a.para).toBe("admin");
    }
  });
});

describe("busca da ajuda", () => {
  it("cada pergunta escrita no manual acha o próprio artigo", () => {
    const erradas = ARTIGOS.flatMap((a) => a.perguntas.filter((p) => melhor(p)?.artigo.id !== a.id).map((p) => `${p} → ${melhor(p)?.artigo.id}`));
    expect(erradas).toEqual([]);
  });

  // Jeitos de perguntar que NÃO estão no manual.
  const casos: [string, string][] = [
    ["como eu crio um novo usuário?", "criar-usuario"],
    ["quero adicionar uma pessoa nova", "criar-usuario"],
    ["preciso cadastrar um servidor novo pra usar o sistema com login", "criar-usuario"],
    ["como mudo a cor", "mudar-aparencia"],
    ["mudar aparencia", "mudar-aparencia"],
    ["onde eu coloco a logomarca", "mudar-aparencia"],
    ["cadastrar maquina nova", "cadastrar-bem"],
    ["como eu cadastro alguma coisa", "cadastrar-bem"],
    ["COMO CADASTRAR UM EQUIPAMENTO", "cadastrar-bem"],
    ["dar baixa", "mudar-status"],
    ["a impressora quebrou", "mudar-status"],
    ["mandar o pc pra outra sala", "mover-bem"],
    ["transferi um notebook de departamento", "mover-bem"],
    ["apagar item duplicado", "excluir-bem"],
    ["deletar bem", "excluir-bem"],
    ["baixar em excel", "baixar-excel"],
    ["exportar relatorio", "baixar-excel"],
    ["subir excel", "importar-planilha"],
    ["importar os bens", "importar-planilha"],
    ["exportar json", "modelos-de-configuracao"],
    ["esqueci a senha", "problemas-para-entrar"],
    ["trocar senha", "trocar-minha-senha"],
    ["tirar uma foto", "fotos-do-bem"],
    ["pendencias o que são", "o-que-e-pendencia"],
    ["mudar o local de varios bens", "preencher-varios"],
    ["criar sala", "setores-e-locais"],
    ["patrimonio duplicado", "numero-repetido"],
    ["quem mexeu nesse bem? histórico", "ficha-do-bem"],
    ["ligar tela no computador", "computador-e-monitor"],
    ["desativar um funcionario", "mudar-usuario"],
    ["como cadastro uma cadeira", "cadastrar-bem"],
    ["cadastrar uma geladeira", "cadastrar-bem"],
    ["criar novo tecnico", "criar-usuario"],
    ["mudar o nome do sistema", "mudar-aparencia"],
  ];
  it.each(casos)("%s", (pergunta, id) => {
    expect(buscar(pergunta, indice).slice(0, 3).map((a) => `${a.artigo.id} ${a.nota.toFixed(2)}`)[0]).toMatch(new RegExp(`^${id} `));
  });

  it.each([
    ["cadatrar usuaro", "criar-usuario"],
    ["mudar aparensia", "mudar-aparencia"],
    ["improtar planila", "importar-planilha"],
    ["trocar a sehna", "trocar-minha-senha"],
    ["resolver pendensias", "resolver-pendencia"],
  ])("entende erro de digitação: %s", (pergunta, id) => {
    expect(melhor(pergunta)?.artigo.id).toBe(id);
  });

  it("não finge que sabe", () => {
    for (const p of ["", "como eu", "???", "receita de bolo de cenoura", "previsão do tempo amanhã", "qual o salário mínimo", "zzzzzz"]) {
      expect(melhor(p)?.nota ?? 0, p).toBeLessThan(CERTEZA);
    }
  });

  it("respeita o perfil: ensina quem pode e avisa quem não pode", () => {
    const admin = responder("como eu crio um novo usuário", "administrador");
    expect([admin.artigo?.id, admin.restrito]).toEqual(["criar-usuario", null]);
    for (const perfil of ["tecnico", "consulta"] as const) {
      const r = responder("como eu crio um novo usuário", perfil);
      expect([r.artigo, r.restrito?.id]).toEqual([null, "criar-usuario"]);
      expect(r.opcoes.every((a) => a.para !== "admin")).toBe(true);
    }
    expect(responder("mover um bem", "tecnico").artigo?.id).toBe("mover-bem");
    expect(responder("mover um bem", "consulta").restrito?.id).toBe("mover-bem");
  });

  it("na dúvida entre dois assuntos, mostra os dois em vez de escolher", () => {
    const r = responder("excel", "administrador");
    expect(r.artigo).toBeNull();
    expect(r.opcoes.map((a) => a.id)).toEqual(expect.arrayContaining(["baixar-excel", "importar-planilha"]));
  });

  it("aguenta pergunta enorme", () => {
    expect(() => responder("usuaro ".repeat(5000), "administrador")).not.toThrow();
  });

  it("reduz a palavra ao radical", () => {
    for (const p of ["cadastro", "cadastrar", "cadastrei", "cadastrado", "cadastros"]) expect(radical(p)).toBe("cadastr");
    expect(radical("imagens")).toBe(radical("imagem"));
    expect(radical("locais")).toBe(radical("local"));
  });
});
