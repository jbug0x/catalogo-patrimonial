import { desc, eq, gte } from "drizzle-orm";
import Link from "next/link";
import type { ReactNode } from "react";
import { Cartao, classesBotao, cx, Input, Titulo } from "@/components/ui";
import { db } from "@/db";
import { bens as tabelaBens, categorias, movimentacoes, setores } from "@/db/schema";
import { exigirUsuario } from "@/lib/auth";
import { STATUS } from "@/lib/bens";
import { bensPorMarca, inicioDasSemanas, porSemana, porSetor, SEMANAS } from "@/lib/inicio";
import { resumirPendencias } from "@/lib/pendencias";
import { painelDePendencias } from "@/lib/pendencias-bd";
import { podeEditar } from "@/lib/perfis";
import { Degraus, Marcas } from "./graficos-inicio";

const COR_STATUS: Record<(typeof STATUS)[number]["valor"], string> = {
  ativo: "bg-slate-300",
  guardado: "bg-slate-500",
  emprestado: "bg-slate-800",
  em_manutencao: "bg-blue-700",
  para_baixa: "bg-blue-400",
  baixado: "bg-slate-200",
};
const MAX_LINHAS = 6;
const num = (n: number) => n.toLocaleString("pt-BR");
const plural = (n: number, um: string, varios: string) => `${num(n)} ${n === 1 ? um : varios}`;

export default async function PaginaInicio() {
  const usuario = await exigirUsuario();
  const agora = new Date();

  const [painel, listaCategorias, movimentos, recentes, novos] = await Promise.all([
    painelDePendencias(db),
    db.select({ id: categorias.id, nome: categorias.nome }).from(categorias),
    db.select({ em: movimentacoes.criadoEm }).from(movimentacoes).where(gte(movimentacoes.criadoEm, inicioDasSemanas(agora))),
    db
      .select({ id: movimentacoes.id, bemId: tabelaBens.id, descricao: tabelaBens.descricao, codigo: tabelaBens.codigo, setor: setores.nome })
      .from(movimentacoes)
      .innerJoin(tabelaBens, eq(tabelaBens.id, movimentacoes.bemId))
      .leftJoin(setores, eq(setores.id, movimentacoes.paraSetorId))
      .orderBy(desc(movimentacoes.criadoEm))
      .limit(3),
    db
      .select({ id: tabelaBens.id, descricao: tabelaBens.descricao, codigo: tabelaBens.codigo })
      .from(tabelaBens)
      .orderBy(desc(tabelaBens.criadoEm), desc(tabelaBens.codigo))
      .limit(8),
  ]);
  const bens = [...painel.bens.values()];
  const editor = podeEditar(usuario.perfil);

  const busca = (
    <form action="/bens" role="search" className="mb-4 flex gap-2 md:hidden">
      <Input name="q" type="search" placeholder="Patrimônio, série, nome na rede…" aria-label="Buscar bem" autoComplete="off" />
      <button type="submit" className={classesBotao("secundario")}>
        Buscar
      </button>
    </form>
  );
  const cadastrar = editor && (
    <Link href="/bens/novo" className={cx(classesBotao("primario"), "shrink-0")}>
      Cadastrar bem
    </Link>
  );

  if (!bens.length) {
    return (
      <>
        <Titulo descricao="Nenhum bem cadastrado ainda.">Visão geral</Titulo>
        <div className="flex flex-wrap gap-2">
          {cadastrar}
          {usuario.perfil === "administrador" && (
            <Link href="/admin/importar" className={classesBotao("secundario")}>
              Importar uma planilha
            </Link>
          )}
        </div>
      </>
    );
  }

  const tipos = resumirPendencias(painel.pendencias).sort((a, b) => b.total - a.total);
  const tabela = porSetor(bens, (id) => painel.porBem.has(id));
  const status = STATUS.map((s) => ({ ...s, n: bens.filter((b) => b.status === s.valor).length, cor: COR_STATUS[s.valor] }));
  const contagem = new Map<string | null, number>();
  for (const b of bens) contagem.set(b.categoria, (contagem.get(b.categoria) ?? 0) + 1);
  const porCategoria = [...contagem].sort((a, b) => b[1] - a[1]);
  // Situações zeradas só entram para a lista ficar da altura da de categorias, ao lado.
  let vagas = Math.min(porCategoria.length, MAX_LINHAS) - status.filter((s) => s.n).length;
  const statusVisiveis = status.filter((s) => s.n > 0 || vagas-- > 0);
  const idDaCategoria = new Map(listaCategorias.map((c) => [c.nome, c.id]));
  const semanas = porSemana(movimentos.map((m) => m.em), agora);
  const porMarca = bensPorMarca(bens.length);
  const temMovimento = movimentos.length > 0;

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <Titulo descricao={`${plural(bens.length, "bem", "bens")} em ${plural(tabela.total, "setor", "setores")}`}>Visão geral</Titulo>
        {cadastrar}
      </div>
      {busca}

      {/* Duas colunas da mesma altura: na esquerda o gráfico estica, na direita as linhas da tabela. */}
      <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-2">
          <Cartao className="bg-linear-150 from-blue-200 to-superficie to-60% p-4 sm:p-5">
            <Cabeca titulo="Pendências" nota={painel.porBem.size ? `em ${plural(painel.porBem.size, "bem", "bens")}` : undefined} />
            <Grande n={painel.pendencias.length} />
            {tipos.length ? (
              <Linhas
                linhas={tipos.slice(0, MAX_LINHAS).map((t) => ({ chave: t.tipo, rotulo: t.rotulo, n: t.total, href: `/pendencias?tipo=${t.tipo}` }))}
              />
            ) : (
              <p className="mt-2 text-sm">Está tudo preenchido e sem conflito.</p>
            )}
            {tipos.length > MAX_LINHAS && (
              <Link href="/pendencias" className="block border-t border-slate-200 pt-2 text-sm text-blue-700 hover:underline">
                Ver {plural(tipos.length - MAX_LINHAS, "outro tipo", "outros tipos")}
              </Link>
            )}
          </Cartao>

          {temMovimento ? (
            <Cartao className="flex flex-1 flex-col p-4 sm:p-5">
              <Cabeca titulo="Movimentações" nota={`${SEMANAS} semanas`} />
              <Grande n={movimentos.length} nota={`${num(semanas[SEMANAS - 1])} nos últimos 7 dias`} />
              <div className="mt-3 flex flex-1">
                <Degraus valores={semanas} />
              </div>
              <ul className="mt-3 text-sm">
                {recentes.map((m) => (
                  <li key={m.id} className="border-t border-slate-200">
                    <Link href={`/bens/${m.bemId}`} className="flex justify-between gap-3 py-2 hover:text-slate-900">
                      <span className="truncate">{m.descricao}</span>
                      <span className="max-w-[50%] shrink-0 truncate text-slate-900">{m.setor ?? m.codigo}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Cartao>
          ) : (
            <Cartao className="flex flex-1 flex-col p-4 sm:p-5">
              <Cabeca titulo="Últimos cadastrados" />
              <Linhas esticar linhas={novos.map((b) => ({ chave: b.id, rotulo: b.descricao, n: b.codigo, href: `/bens/${b.id}` }))} />
            </Cartao>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-2">
          <Cartao className="p-4 sm:p-5">
            <Cabeca titulo="Situação dos bens" nota={bens.length < 120 ? undefined : `1 marca = ${plural(porMarca, "bem", "bens")}`} />
            <Grande n={bens.length} nota={bens.length === 1 ? "bem cadastrado" : "bens cadastrados"} />
            <div className="my-4">
              <Marcas partes={status} porMarca={porMarca} />
            </div>
            <div className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
              <Linhas linhas={statusVisiveis.map((s) => ({ chave: s.valor, rotulo: s.rotulo, n: s.n, cor: s.cor, href: `/bens?status=${s.valor}` }))} />
              <Linhas
                esticar
                linhas={porCategoria.slice(0, MAX_LINHAS).map(([nome, n]) => ({
                  chave: nome ?? "sem",
                  rotulo: nome ?? "Sem categoria",
                  n,
                  href: `/bens?categoria=${nome ? idDaCategoria.get(nome) : "sem"}`,
                }))}
              />
            </div>
          </Cartao>

          <Cartao className="flex flex-1 flex-col p-4 sm:p-5">
            <Cabeca
              titulo="Bens por setor"
              nota={
                <Link href="/resumo" className="hover:text-slate-900 hover:underline">
                  Abrir o resumo
                </Link>
              }
            />
            <TabelaSetores tabela={tabela} total={bens.length} />
          </Cartao>
        </div>
      </div>
    </>
  );
}

function Cabeca({ titulo, nota }: { titulo: string; nota?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="text-sm font-semibold text-slate-900">{titulo}</h2>
      {nota && <span className="shrink-0 text-xs text-slate-600">{nota}</span>}
    </div>
  );
}

function Grande({ n, nota }: { n: number; nota?: string }) {
  return (
    <p className="mt-1 text-5xl leading-none font-light tracking-[-0.05em] text-slate-900">
      {num(n)}
      {nota && <span className="ml-2 text-xs font-normal tracking-normal text-slate-600">{nota}</span>}
    </p>
  );
}

type Linha = { chave: string; rotulo: string; n: number | string; href: string; cor?: string };

function Linhas({ linhas, esticar = false }: { linhas: Linha[]; esticar?: boolean }) {
  return (
    <ul className={cx("mt-3 text-sm sm:mt-2", esticar && "flex flex-1 flex-col")}>
      {linhas.map((l) => (
        <li key={l.chave} className={cx("border-t border-slate-200", esticar && "flex max-h-14 flex-1 flex-col justify-center")}>
          <Link href={l.href} className="flex items-center gap-2 py-2 hover:text-slate-900">
            {l.cor && <i aria-hidden className={cx("size-2 shrink-0 rounded-[1px]", l.cor)} />}
            <span className="min-w-0 flex-1 truncate" title={l.rotulo}>
              {l.rotulo}
            </span>
            <span className="font-medium text-slate-900 tabular-nums">{typeof l.n === "number" ? num(l.n) : l.n}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function TabelaSetores({ tabela, total }: { tabela: ReturnType<typeof porSetor>; total: number }) {
  const linhas = [
    ...tabela.linhas.map((l) => ({ ...l, chave: l.id!, href: `/bens?setor=${l.id}` })),
    ...(tabela.outros ? [{ ...tabela.outros, chave: "outros", nome: `Outros ${num(tabela.outros.quantos)} setores`, href: "/resumo?ver=tabela&por=setor" }] : []),
    ...(tabela.semSetor ? [{ ...tabela.semSetor, chave: "sem", href: "/bens?setor=sem" }] : []),
  ];
  // Cada faixa começa onde a anterior terminou: juntas, somam o total.
  const inicios = linhas.map((_, i) => linhas.slice(0, i).reduce((s, l) => s + l.bens, 0) / total);
  const direita = "text-right tabular-nums";
  return (
    <table className="mt-1 w-full flex-1 text-sm">
      <thead className="text-xs text-slate-600">
        <tr className="h-9 *:font-normal">
          <th scope="col" className="text-left">Setor</th>
          <th scope="col" className={direita}>Bens</th>
          <th scope="col" className={cx(direita, "hidden sm:table-cell")}>Computadores</th>
          <th scope="col" className={direita}>Com pendência</th>
          <th scope="col" colSpan={2} className={cx(direita, "hidden sm:table-cell")}>Parte do total</th>
        </tr>
      </thead>
      <tbody>
        {linhas.map((l, i) => (
          <tr key={l.chave} className="h-9 border-t border-slate-200">
            <th scope="row" className="max-w-0 min-w-24 truncate pr-3 text-left font-medium text-slate-900">
              <Link href={l.href} className="hover:underline" title={l.nome}>
                {l.nome}
              </Link>
            </th>
            <td className={direita}>{num(l.bens)}</td>
            <td className={cx(direita, "hidden sm:table-cell")}>{l.computadores ? num(l.computadores) : "–"}</td>
            <td className={cx(direita, l.comPendencia > 0 && "text-blue-700")}>{l.comPendencia ? num(l.comPendencia) : "–"}</td>
            <td className="hidden w-32 pl-8 sm:table-cell">
              <span aria-hidden className="relative block h-[3px] bg-slate-200">
                <i className={cx("absolute h-full", i ? "bg-slate-500" : "bg-blue-700")} style={{ left: `${inicios[i] * 100}%`, width: `${(l.bens / total) * 100}%` }} />
              </span>
            </td>
            <td className={cx(direita, "hidden w-16 sm:table-cell")}>{((l.bens / total) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
