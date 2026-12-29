import Link from "next/link";
import type { ReactNode } from "react";
import { Cartao, cx } from "@/components/ui";

// Gráficos de barra em HTML puro: sem JavaScript, leves no celular e cada barra é um link.
const DESTAQUE = "bg-blue-700";
const NEUTRO = "bg-slate-400";
export const CORES_MONITOR = { com: DESTAQUE, sem: "bg-slate-600", naoInformado: "bg-slate-300" };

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

const tituloDoQuadro = "text-sm font-semibold text-slate-900";

/** Altura aproximada em pixels, para repartir os quadros entre as colunas. */
export const alturaDoGrafico = (barras: number, extra = 0) => 72 + Math.max(1, barras) * 33 + extra;

/** Estica com a coluna; as barras dividem a altura entre si. */
export function CartaoGrafico({ titulo, nota, children }: { titulo: string; nota?: ReactNode; children: ReactNode }) {
  return (
    <Cartao className="flex flex-auto flex-col p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className={tituloDoQuadro}>{titulo}</h2>
        {nota && <div className="text-xs text-slate-600">{nota}</div>}
      </div>
      {children}
    </Cartao>
  );
}

/** Quantos ficaram de fora do gráfico por não ter o campo preenchido. Na escala, esconderiam os demais. */
export function ForaDoGrafico({ n, texto, href }: { n: number; texto: string; href?: string }) {
  if (!n) return null;
  const conteudo = `+ ${num(n)} ${texto}`;
  return (
    <p className="border-t border-slate-200 pt-2.5 text-sm text-slate-600">
      {href ? (
        <Link href={href} className="text-blue-700 hover:underline">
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
    <ul className="flex flex-1 flex-col text-sm">
      {barras.map((b) => {
        const partes = (b.partes ?? [{ cor: b.neutra ? NEUTRO : DESTAQUE, valor: b.valor }]).filter((p) => p.valor > 0);
        const conteudo = (
          <>
            <span className={cx("shrink-0 leading-tight break-words", rotulosLongos ? "w-40 sm:w-64" : "w-28 sm:w-40")}>{b.rotulo}</span>
            <span className="flex h-1.5 min-w-0 flex-1 bg-slate-100">
              <span className="flex h-full gap-0.5" style={{ width: `${(b.valor / maior) * 100}%` }}>
                {partes.map((p, i) => (
                  <span key={i} className={cx("h-full min-w-0.5", p.cor)} style={{ flex: `${p.valor} 1 0` }} />
                ))}
              </span>
            </span>
            <span className="w-11 shrink-0 text-right font-medium text-slate-900 tabular-nums">{num(b.valor)}</span>
            <span
              aria-hidden
              className="pointer-events-none absolute bottom-full left-28 z-[5] hidden w-max max-w-60 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs text-slate-50 group-hover:block group-focus-visible:block"
            >
              <span className="font-medium">{b.rotulo}</span>
              <br />
              {b.detalhe}
            </span>
          </>
        );
        const classes = "group relative flex flex-1 items-center gap-3 py-1.5";
        const nome = `${b.rotulo}: ${b.detalhe}`;
        return (
          <li key={b.chave} className="flex max-h-16 min-h-[33px] flex-auto border-t border-slate-200">
            {b.href ? (
              <Link href={b.href} aria-label={nome} className={cx(classes, "hover:bg-slate-50 hover:text-slate-900")}>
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
          <span className={cx("size-2 rounded-[1px]", i.cor)} />
          {i.rotulo}
        </li>
      ))}
    </ul>
  );
}

export function Numero({ rotulo, valor, detalhe, href }: { rotulo: string; valor: number; detalhe?: string; href?: string }) {
  const conteudo = (
    <>
      <p className="text-sm font-semibold text-slate-900">{rotulo}</p>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-4xl leading-none font-light tracking-[-0.05em] text-slate-900 sm:text-5xl">
        {num(valor)}
        {detalhe && <span className="text-xs font-normal tracking-normal text-slate-600">{detalhe}</span>}
      </p>
    </>
  );
  const classes = "block rounded-xl border border-slate-200 bg-superficie p-4 sm:p-5";
  return href ? (
    <Link href={href} className={cx(classes, "hover:border-slate-400")}>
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
  const fixa = "sticky left-0 bg-superficie py-2 pr-3 pl-4 text-left sm:pl-5";
  const numero = "px-3 py-2 text-right tabular-nums last:pr-4 sm:last:pr-5";
  return (
    <Cartao className="p-0">
      <h2 className={cx(tituloDoQuadro, "px-4 pt-4 pb-1 sm:px-5")}>{titulo}</h2>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={titulo}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs text-slate-600">
              {colunas.map((c, i) => (
                <th key={c} scope="col" className={cx("align-bottom font-normal", i === 0 ? fixa : numero)}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {linhas.map((l) => (
              <tr key={l.chave}>
                <th scope="row" className={cx(fixa, "min-w-32 font-medium text-slate-900")}>
                  {l.href ? (
                    <Link href={l.href} className="hover:underline">
                      {l.nome}
                    </Link>
                  ) : (
                    l.nome
                  )}
                </th>
                {l.valores.map((v, i) => (
                  <td key={i} className={cx(numero, !v && "text-slate-500")}>
                    {v ? num(v) : "–"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-slate-300 font-semibold text-slate-900">
              <th scope="row" className={fixa}>
                Total
              </th>
              {total.map((v, i) => (
                <td key={i} className={numero}>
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
