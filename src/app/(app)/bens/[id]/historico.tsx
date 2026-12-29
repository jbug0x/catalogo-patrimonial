import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/components/ui";
import { formatarData } from "@/lib/bens";
import type { BemDetalhado } from "@/lib/consultas-bens";

type Mudancas = Record<string, unknown> | null;
type Item = { id: string; em: Date; quem: string | null; linhas: ReactNode[]; mudouDeLugar?: boolean };

/** Quantos aparecem de saída, no mínimo; o resto fica em "Ver mais". */
const MINIMO = 3;
const texto = (v: unknown) => (v === null || v === undefined || v === "" ? "(vazio)" : Array.isArray(v) ? v.join(", ") || "(vazio)" : String(v));

function descrever(acao: string, antes: Mudancas, depois: Mudancas): ReactNode[] {
  if (acao === "criar") return ["Cadastrado"];
  if (acao === "editar") return Object.keys(depois ?? {}).map((campo) => `${campo}: ${texto(antes?.[campo])} → ${texto(depois?.[campo])}`);
  return [acao];
}

/** Movimentações e alterações numa linha do tempo só, da mais nova para a mais antiga. */
export function itensDoHistorico(bem: BemDetalhado): Item[] {
  const itens: Item[] = [
    ...bem.movimentacoes.map((m) => ({
      id: m.id,
      em: m.criadoEm,
      quem: m.usuario ?? "–",
      mudouDeLugar: true,
      linhas: [
        m.deLocal !== m.paraLocal && `Local: ${m.deLocal ?? "(sem local)"} → ${m.paraLocal ?? "(sem local)"}`,
        m.deSetor !== m.paraSetor && `Setor: ${m.deSetor ?? "(sem setor)"} → ${m.paraSetor ?? "(sem setor)"}`,
        <span key="motivo" className="text-slate-600">
          Motivo: {m.motivo}
        </span>,
      ].filter(Boolean),
    })),
    // "mover" também fica na auditoria, mas a movimentação acima já conta tudo.
    ...bem.eventos
      .filter((e) => e.acao !== "mover")
      .map((e) => ({ id: e.id, em: e.criadoEm, quem: e.usuario ?? "sistema", linhas: descrever(e.acao, e.antes as Mudancas, e.depois as Mudancas) })),
  ];
  if (bem.importacaoId) {
    itens.push({
      id: "importacao",
      em: bem.criadoEm,
      quem: bem.criadoPor,
      linhas: [
        <Link key="link" href={`/admin/importar/${bem.importacaoId}`} className="text-blue-700 underline">
          Importado da planilha
        </Link>,
      ],
    });
  }
  return itens.sort((a, b) => b.em.getTime() - a.em.getTime());
}

const alturaDoItem = (i: Item) => 32 + i.linhas.length * 20;
export const alturaDoHistorico = (itens: Item[]) => 60 + itens.slice(0, MINIMO).reduce((s, i) => s + alturaDoItem(i), 0);

/** Quantos itens cabem na altura dada (em pixels, aproximada). */
export function quantosCabem(itens: Item[], altura: number) {
  let n = 0;
  for (let usado = 60; n < itens.length && (n < MINIMO || usado + alturaDoItem(itens[n]) <= altura); n++) usado += alturaDoItem(itens[n]);
  return n;
}

export function Historico({ itens, visiveis = MINIMO }: { itens: Item[]; visiveis?: number }) {
  if (!itens.length) return <p className="text-sm text-slate-600">Sem registros.</p>;
  const resto = itens.slice(visiveis);
  return (
    <>
      <Lista itens={itens.slice(0, visiveis)} esticar />
      {resto.length > 0 && (
        <details className="group text-sm">
          <summary className="cursor-pointer border-t border-slate-200 pt-3 text-blue-700 group-open:mb-3">Ver mais {resto.length}</summary>
          <Lista itens={resto} />
        </details>
      )}
    </>
  );
}

function Lista({ itens, esticar = false }: { itens: Item[]; esticar?: boolean }) {
  return (
    <ol className={cx("flex flex-col text-sm", esticar && "flex-1")}>
      {itens.map((i) => (
        <li key={i.id} className={cx("relative pb-4 pl-5 before:absolute before:top-3 before:bottom-0 before:left-[3px] before:w-px before:bg-slate-300 last:before:hidden", esticar && "flex-1 last:flex-none")}>
          <i aria-hidden className={cx("absolute top-1.5 left-0 size-[7px] rounded-full", i.mudouDeLugar ? "bg-blue-700" : "bg-slate-500")} />
          {i.linhas.map((linha, n) => (
            <p key={n} className="break-words text-slate-800">
              {linha}
            </p>
          ))}
          <p className="text-xs text-slate-600">{[i.quem, formatarData(i.em)].filter(Boolean).join(" · ")}</p>
        </li>
      ))}
    </ol>
  );
}
