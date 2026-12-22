import Link from "next/link";
import type { ReactNode } from "react";
import { Cartao, cx } from "@/components/ui";

// Gráficos de barra em HTML puro: sem JavaScript, leves no celular e cada barra é um link.
const AZUL = "bg-blue-600";
const DOURADO = "bg-amber-400";
const NEUTRO = "bg-slate-300";
export const CORES_MONITOR = { com: AZUL, sem: DOURADO, naoInformado: NEUTRO };

const num = (n: number) => n.toLocaleString("pt-BR");
export const porcento = (n: number, total: number) =>
  total ? (n / total).toLocaleString("pt-BR", { style: "percent", maximumFractionDigits: 1 }) : "0%";

export type Barra = {
  chave: string;
  rotulo: string;
  valor: number;
  href?: string;
  /** O que falta preencher aparece em cinza, para não competir com os dados. */
  neutra?: boolean;
  detalhe: string;
  /** Barra empilhada; a soma é `valor`. */
  partes?: { cor: string; valor: number }[];
};

export function CartaoGrafico({ titulo, nota, children }: { titulo: string; nota?: ReactNode; children: ReactNode }) {
  return (
    <Cartao>
      <h2 className="font-bold text-slate-900">{titulo}</h2>
      {nota && <div className="mt-0.5 text-xs text-slate-600">{nota}</div>}
      <div className="mt-3">{children}</div>
    </Cartao>
  );
}

/** Quantos ficaram de fora do gráfico por não ter o campo preenchido. Na escala, esconderiam os demais. */
export function ForaDoGrafico({ n, texto, href }: { n: number; texto: string; href?: string }) {
  if (!n) return null;
  const conteudo = `+ ${num(n)} ${texto}`;
  return (
    <p className="mt-2 border-t border-slate-100 pt-2 text-sm text-amber-800">
      {href ? (
        <Link href={href} className="underline underline-offset-2">
          {conteudo}
        </Link>
      ) : (
        conteudo
      )}
    </p>
  );
}

export function Barras({ barras, rotulosLongos = false }: { barras: Barra[]; rotulosLongos?: boolean }) {
  const maior = Math.max(1, ...barras.map((b) => b.valor));
  if (!barras.length) return <p className="text-sm text-slate-600">Nenhum preenchido ainda.</p>;
  return (
    <ul>
      {barras.map((b) => {
        const partes = (b.partes ?? [{ cor: b.neutra ? NEUTRO : AZUL, valor: b.valor }]).filter((p) => p.valor > 0);
        const conteudo = (
          <>
            <span className={cx("shrink-0 py-0.5 text-right leading-tight break-words text-slate-700", rotulosLongos ? "w-40 sm:w-52" : "w-32 sm:w-36")}>{b.rotulo}</span>
            <span className="flex min-w-0 flex-1 items-center gap-2 self-stretch border-l border-slate-300 py-1.5">
              {/* 3rem ficam reservados para o número na ponta. */}
              <span className="flex h-4 gap-0.5" style={{ width: `calc((100% - 3rem) * ${b.valor / maior})` }}>
                {partes.map((p, i) => (
                  <span
                    key={i}
                    className={cx("h-full min-w-0.5", p.cor, i === partes.length - 1 && "rounded-r")}
                    style={{ flex: `${p.valor} 1 0` }}
                  />
                ))}
              </span>
              <span className="text-slate-900 tabular-nums">{num(b.valor)}</span>
            </span>
            <span
              aria-hidden
              className="pointer-events-none absolute bottom-full left-32 z-[5] hidden w-max max-w-60 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs text-white shadow-lg group-hover:block group-focus-visible:block"
            >
              <span className="font-medium">{b.rotulo}</span>
              <br />
              {b.detalhe}
            </span>
          </>
        );
        const classes = "group relative flex items-center gap-2 rounded text-sm hover:bg-slate-50";
        const nome = `${b.rotulo}: ${b.detalhe}`;
        return (
          <li key={b.chave}>
            {b.href ? (
              <Link href={b.href} aria-label={nome} className={classes}>
                {conteudo}
              </Link>
            ) : (
              <div className={classes}>{conteudo}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function Legenda({ itens }: { itens: { cor: string; rotulo: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1">
      {itens.map((i) => (
        <li key={i.rotulo} className="flex items-center gap-1.5">
          <span className={cx("size-2.5 rounded-sm", i.cor)} />
          {i.rotulo}
        </li>
      ))}
    </ul>
  );
}

export function Numero({ rotulo, valor, detalhe, href }: { rotulo: string; valor: number; detalhe?: string; href?: string }) {
  const conteudo = (
    <>
      <p className="text-sm text-slate-600">{rotulo}</p>
      <p className="font-display text-3xl font-black text-slate-700 sm:text-4xl">{num(valor)}</p>
      {detalhe && <p className="text-xs text-slate-600">{detalhe}</p>}
    </>
  );
  const classes = "block rounded-xl bg-white p-3 shadow-cartao sm:p-4";
  return href ? (
    <Link href={href} className={cx(classes, "hover:ring-2 hover:ring-blue-200")}>
      {conteudo}
    </Link>
  ) : (
    <div className={classes}>{conteudo}</div>
  );
}

/** Tabela larga: rola de lado no celular, com a primeira coluna fixa. */
export function Tabela({
  titulo,
  colunas,
  linhas,
  total,
}: {
  titulo: string;
  colunas: string[];
  linhas: { chave: string; nome: string; href?: string; valores: number[] }[];
  total: number[];
}) {
  const fixa = "sticky left-0 px-3 py-2 text-left";
  return (
    <Cartao>
      <h2 className="px-3 pb-2 font-bold text-slate-900">{titulo}</h2>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={titulo}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-slate-200 bg-slate-50 text-xs text-slate-600">
              {colunas.map((c, i) => (
                <th key={c} scope="col" className={cx("align-bottom font-medium", i === 0 ? cx(fixa, "bg-slate-50") : "px-3 py-2 text-right")}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {linhas.map((l) => (
              <tr key={l.chave}>
                <th scope="row" className={cx(fixa, "min-w-32 bg-white font-normal text-slate-800")}>
                  {l.href ? (
                    <Link href={l.href} className="text-blue-700 underline-offset-2 hover:underline">
                      {l.nome}
                    </Link>
                  ) : (
                    l.nome
                  )}
                </th>
                {l.valores.map((v, i) => (
                  <td key={i} className={cx("px-3 py-2 text-right tabular-nums", v ? "text-slate-900" : "text-slate-400")}>
                    {num(v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-slate-300 font-semibold text-slate-900">
              <th scope="row" className={cx(fixa, "bg-white")}>
                Total
              </th>
              {total.map((v, i) => (
                <td key={i} className="px-3 py-2 text-right tabular-nums">
                  {num(v)}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </Cartao>
  );
}
