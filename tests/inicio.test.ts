import { describe, expect, it } from "vitest";
import { bensPorMarca, porSemana, porSetor, SEMANAS, type BemDoInicio } from "@/lib/inicio";

const bem = (id: string, setor: string | null, tipo: BemDoInicio["tipo"] = "geral"): BemDoInicio => ({ id, status: "ativo", categoria: null, tipo, setorId: setor, setor });

describe("painel do Início", () => {
  it("junta os setores que não cabem, sem perder bem nenhum e com 'sem setor' à vista", () => {
    const bens = Array.from({ length: 12 }, (_, s) => Array.from({ length: s + 1 }, (_, i) => bem(`${s}-${i}`, `S${s}`, "computador"))).flat();
    bens.push(bem("x", null));
    const t = porSetor(bens, (id) => id === "x" || id === "0-0");
    expect([t.total, t.linhas.length, t.outros?.quantos, t.semSetor?.comPendencia, t.outros?.comPendencia]).toEqual([12, 6, 6, 1, 1]);
    expect(t.linhas[0].nome).toBe("S11");
    expect(t.linhas.reduce((s, l) => s + l.bens, 0) + t.outros!.bens + t.semSetor!.bens).toBe(bens.length);
  });

  it("não cria 'outros' quando cabe tudo", () => {
    const t = porSetor([bem("a", "A"), bem("b", "B")], () => false);
    expect([t.linhas.length, t.outros, t.semSetor]).toEqual([2, null, null]);
  });

  it("a marca vale mais bens quando há muitos", () => {
    expect([1, 600, 601, 1500, 6000, 6001].map(bensPorMarca)).toEqual([1, 1, 2, 5, 10, 20]);
  });

  it("separa por semana, com a atual no fim", () => {
    const agora = new Date("2026-12-29T12:00:00Z");
    const ha = (dias: number) => new Date(agora.getTime() - dias * 86_400_000);
    const s = porSemana([ha(0), ha(6.9), ha(7), ha(83.9), ha(84), ha(-1)], agora);
    expect([s.length, s[SEMANAS - 1], s[SEMANAS - 2], s[0], s.reduce((a, b) => a + b)]).toEqual([SEMANAS, 2, 1, 1, 4]);
  });
});
