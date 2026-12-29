import type { Metadata } from "next";
import Link from "next/link";
import { LembrarLista } from "@/components/lembrar-lista";
import { classesBotao, cx, Titulo } from "@/components/ui";
import { exigirUsuario } from "@/lib/auth";
import { CONSERVACOES } from "@/lib/bens";
import { equilibrar } from "@/lib/colunas";
import { queryDosFiltros } from "@/lib/consultas-bens";
import { AGRUPAMENTOS, type Agrupamento, type Contagem } from "@/lib/resumo";
import { FormFiltros } from "../bens/form-filtros";
import { MenusFiltro } from "../bens/menus-filtro";
import { carregarResumo } from "./dados";
import { alturaDoGrafico, Barras, CartaoGrafico, CORES_MONITOR, ForaDoGrafico, Legenda, Numero, porcento, Tabela } from "./graficos";

export const metadata: Metadata = { title: "Resumo" };

const TITULOS: Record<Agrupamento, string> = {
  categoria: "Bens por categoria",
  setor: "Bens por setor",
  local: "Bens por local",
};

export default async function PaginaResumo({ searchParams }: PageProps<"/resumo">) {
  await exigirUsuario();
  const sp = await searchParams;
  const { resumo, parametros, opcoes, filtrosTexto } = await carregarResumo(sp);
  const emTabela = sp.ver === "tabela";
  const por = AGRUPAMENTOS.find((a) => a.valor === sp.por)?.valor ?? "categoria";
  const { geral, computadores, pendencias } = resumo;
  const filtrando = filtrosTexto.length > 0;

  const url = (base: string, extra: Record<string, string> = {}) => {
    const q = queryDosFiltros(parametros, extra);
    return q ? `${base}?${q}` : base;
  };
  const verBens = (extra: Record<string, string> = {}) => url("/bens", extra);
  const abas = (
    itens: { rotulo: string; href: string; atual: boolean }[],
    rotulo: string,
  ) => (
    <nav aria-label={rotulo} className="inline-flex rounded-lg border border-slate-200 bg-superficie p-0.5">
      {itens.map((i) => (
        <Link
          key={i.rotulo}
          href={i.href}
          scroll={false}
          aria-current={i.atual ? "page" : undefined}
          className={cx("rounded-md px-3 py-1.5 text-sm font-medium", i.atual ? "bg-slate-100 text-slate-900" : "text-slate-600 hover:text-slate-900")}
        >
          {i.rotulo}
        </Link>
      ))}
    </nav>
  );
  const parte = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "bem" : "bens"} (${porcento(n, geral.total)})`;

  const preenchidos = <T extends { id: string }>(grupos: T[]) => grupos.filter((g) => g.id !== "sem");
  const vazios = (grupos: { id: string; total: number }[]) => grupos.find((g) => g.id === "sem")?.total ?? 0;
  const graficos = [
    {
      altura: alturaDoGrafico(CONSERVACOES.length + 1),
      quadro: (
        <CartaoGrafico key="conservacao" titulo="Estado de conservação">
          <Barras
            barras={[
              ...CONSERVACOES.map((c) => ({ chave: c.valor as string, rotulo: c.rotulo, valor: geral.conservacao[c.valor], neutra: false })),
              { chave: "sem", rotulo: "Não informado", valor: geral.semConservacao, neutra: true },
            ].map((b) => ({ ...b, detalhe: parte(b.valor), href: verBens({ conservacao: b.chave }) }))}
          />
        </CartaoGrafico>
      ),
    },
    ...AGRUPAMENTOS.map((a) => ({
      altura: alturaDoGrafico(preenchidos(resumo.por[a.valor]).length, vazios(resumo.por[a.valor]) ? 30 : 0),
      quadro: (
        <CartaoGrafico key={a.valor} titulo={TITULOS[a.valor]}>
          <Barras
            barras={preenchidos(resumo.por[a.valor]).map((g) => ({
              chave: g.id,
              rotulo: g.nome,
              valor: g.total,
              detalhe: parte(g.total),
              href: verBens({ [a.valor]: g.id }),
            }))}
          />
          <ForaDoGrafico
            n={vazios(resumo.por[a.valor])}
            texto={a.vazio.toLowerCase()}
            href={verBens({ [a.valor]: "sem" })}
          />
        </CartaoGrafico>
      ),
    })),
    ...(computadores.geral.total
      ? [
          {
            altura: alturaDoGrafico(preenchidos(computadores.porSetor).length, vazios(computadores.porSetor) ? 30 : 0),
            quadro: (
              <CartaoGrafico
                key="computadores"
                titulo="Computadores por setor"
                nota={
                  <Legenda
                    itens={[
                      { cor: CORES_MONITOR.com, rotulo: "Com monitor secundário" },
                      { cor: CORES_MONITOR.sem, rotulo: "Sem" },
                      { cor: CORES_MONITOR.naoInformado, rotulo: "Não informado" },
                    ]}
                  />
                }
              >
                <Barras
                  barras={preenchidos(computadores.porSetor).map((g) => ({
                    chave: g.id,
                    rotulo: g.nome,
                    valor: g.total,
                    partes: [
                      { cor: CORES_MONITOR.com, valor: g.comMonitor },
                      { cor: CORES_MONITOR.sem, valor: g.semMonitor },
                      { cor: CORES_MONITOR.naoInformado, valor: g.naoInformado },
                    ],
                    detalhe: `${g.comMonitor} com monitor secundário, ${g.semMonitor} sem, ${g.naoInformado} não informado`,
                  }))}
                />
                <ForaDoGrafico n={vazios(computadores.porSetor)} texto="sem setor" />
              </CartaoGrafico>
            ),
          },
        ]
      : []),
    ...(pendencias.total
      ? [
          {
            altura: alturaDoGrafico(pendencias.porTipo.length),
            quadro: (
              <CartaoGrafico key="pendencias" titulo="Pendências por tipo" nota="Um mesmo bem pode ter mais de uma.">
                <Barras
                  rotulosLongos
                  barras={pendencias.porTipo.map((p) => ({
                    chave: p.tipo,
                    rotulo: p.rotulo,
                    valor: p.total,
                    detalhe: `${p.total.toLocaleString("pt-BR")} de ${pendencias.total.toLocaleString("pt-BR")} (${porcento(p.total, pendencias.total)})`,
                    href: filtrando ? undefined : `/pendencias?tipo=${p.tipo}`,
                  }))}
                />
              </CartaoGrafico>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <LembrarLista tela="/resumo" url={url("/resumo", emTabela ? { ver: "tabela", por } : {})} />
      <div className="flex items-start justify-between gap-3">
        <Titulo descricao={filtrando ? filtrosTexto.join(" · ") : "Todos os bens"}>Resumo</Titulo>
        {geral.total > 0 && (
          <a href={url("/resumo/excel")} download className={cx(classesBotao("secundario"), "shrink-0")}>
            Baixar Excel
          </a>
        )}
      </div>

      <div className="mb-3">
        <FormFiltros acao="/resumo">
          {emTabela && <input type="hidden" name="ver" value="tabela" />}
          {emTabela && <input type="hidden" name="por" value={por} />}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <MenusFiltro key={queryDosFiltros(parametros)} parametros={parametros} opcoes={opcoes} />
          </div>
          <noscript>
            <button type="submit" className={cx(classesBotao("secundario", true), "mt-2")}>
              Filtrar
            </button>
          </noscript>
          {filtrando && (
            <Link href={emTabela ? `/resumo?ver=tabela&por=${por}` : "/resumo"} className="mt-2 inline-block text-sm text-blue-700 hover:underline">
              Limpar filtros
            </Link>
          )}
        </FormFiltros>
      </div>

      {geral.total === 0 ? (
        <p className="py-10 text-center text-sm text-slate-600">
          {filtrando ? "Nenhum bem com esses filtros." : "Nenhum bem cadastrado ainda."}
        </p>
      ) : (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
            <Numero rotulo="Total de bens" valor={geral.total} href={verBens()} />
            <Numero
              rotulo="Com pendência"
              valor={geral.comPendencia}
              detalhe={porcento(geral.comPendencia, geral.total)}
              href={verBens({ pendentes: "1" })}
            />
            <Numero rotulo="Sem patrimônio" valor={geral.semPatrimonio} detalhe={porcento(geral.semPatrimonio, geral.total)} />
            <Numero
              rotulo="Em manutenção"
              valor={geral.emManutencao}
              detalhe={porcento(geral.emManutencao, geral.total)}
              // Com outro status já filtrado, o link trocaria o filtro em vez de detalhar.
              href={parametros.status ? undefined : verBens({ status: "em_manutencao" })}
            />
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-2">
            {abas(
              [
                { rotulo: "Gráficos", href: url("/resumo"), atual: !emTabela },
                { rotulo: "Tabela", href: url("/resumo", { ver: "tabela", por }), atual: emTabela },
              ],
              "Forma de ver",
            )}
            {emTabela &&
              abas(
                AGRUPAMENTOS.map((a) => ({
                  rotulo: `Por ${a.rotulo.toLowerCase()}`,
                  href: url("/resumo", { ver: "tabela", por: a.valor }),
                  atual: a.valor === por,
                })),
                "Agrupar por",
              )}
          </div>

          {emTabela ? (
            <div className="space-y-2">
              <Tabela
                titulo={TITULOS[por]}
                colunas={[
                  AGRUPAMENTOS.find((a) => a.valor === por)!.rotulo,
                  "Total",
                  ...CONSERVACOES.map((c) => c.rotulo),
                  "Conservação não informada",
                  "Em manutenção",
                  "Sem patrimônio",
                  "Com pendência",
                ]}
                linhas={resumo.por[por].map((g) => ({ chave: g.id, nome: g.nome, href: verBens({ [por]: g.id }), valores: colunasContagem(g) }))}
                total={colunasContagem(geral)}
              />
              {computadores.geral.total > 0 && (
                <Tabela
                  titulo="Computadores por setor"
                  colunas={["Setor", "Computadores", "Com monitor secundário", "Sem monitor secundário", "Não informado", "Sem patrimônio"]}
                  linhas={computadores.porSetor.map((g) => ({ chave: g.id, nome: g.nome, valores: colunasPc(g) }))}
                  total={colunasPc(computadores.geral)}
                />
              )}
              {pendencias.total > 0 && (
                <Tabela
                  titulo="Pendências por tipo"
                  colunas={["Pendência", "Quantidade"]}
                  linhas={pendencias.porTipo.map((p) => ({
                    chave: p.tipo,
                    nome: p.rotulo,
                    href: filtrando ? undefined : `/pendencias?tipo=${p.tipo}`,
                    valores: [p.total],
                  }))}
                  total={[pendencias.total]}
                />
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2 lg:flex-row">
              {equilibrar(graficos).map((coluna, i) => (
                <div key={i} className="flex min-w-0 flex-1 flex-col gap-2">
                  {coluna.map((g) => g.quadro)}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}

const colunasContagem = (c: Contagem) => [
  c.total,
  ...CONSERVACOES.map((x) => c.conservacao[x.valor]),
  c.semConservacao,
  c.emManutencao,
  c.semPatrimonio,
  c.comPendencia,
];

const colunasPc = (g: { total: number; comMonitor: number; semMonitor: number; naoInformado: number; semPatrimonio: number }) => [
  g.total,
  g.comMonitor,
  g.semMonitor,
  g.naoInformado,
  g.semPatrimonio,
];
