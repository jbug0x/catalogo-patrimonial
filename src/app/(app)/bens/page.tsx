import type { Metadata } from "next";
import Link from "next/link";
import { Cartao, classesBotao, cx, Input, Select, Selo, Titulo } from "@/components/ui";
import { db } from "@/db";
import { exigirUsuario } from "@/lib/auth";
import { rotuloStatus } from "@/lib/bens";
import { BENS_POR_PAGINA, idsDoFiltro, lerFiltros, listarBens, opcoesDeCadastro, queryDosFiltros } from "@/lib/consultas-bens";
import { painelDePendencias } from "@/lib/pendencias-bd";
import { podeEditar } from "@/lib/perfis";
import { comVoltar } from "@/lib/voltar";
import { LembrarLista } from "@/components/lembrar-lista";
import { Paginacao } from "@/components/paginacao";
import { FormFiltros } from "./form-filtros";
import { MenusFiltro } from "./menus-filtro";
import { AvisoExcluido } from "./aviso-excluido";
import { MarcarBem, SelecaoLote } from "./selecao-lote";

export const metadata: Metadata = { title: "Bens" };

export default async function PaginaBens({ searchParams }: PageProps<"/bens">) {
  const usuario = await exigirUsuario();
  const sp = await searchParams;
  const { filtros, parametros } = lerFiltros(sp);
  let pagina = Math.max(1, Math.trunc(Number(sp.pagina)) || 1);

  const { porBem } = await painelDePendencias(db);
  if (parametros.pendentes) filtros.ids = [...porBem.keys()];
  const editor = podeEditar(usuario.perfil);
  const [primeira, opcoes, idsDeTodos] = await Promise.all([
    listarBens(filtros, pagina),
    opcoesDeCadastro(false),
    editor ? idsDoFiltro(filtros) : [],
  ]);
  const total = primeira.total;
  let linhas = primeira.linhas;
  const totalPaginas = Math.max(1, Math.ceil(total / BENS_POR_PAGINA));
  // Depois de preencher em lote a lista filtrada pode encolher: mostra a última página que existe.
  if (pagina > totalPaginas) {
    pagina = totalPaginas;
    linhas = (await listarBens(filtros, pagina)).linhas;
  }
  const filtrando = Object.values(parametros).some(Boolean);
  const linkPagina = (p: number) => {
    const s = queryDosFiltros(parametros, p > 1 ? { pagina: String(p) } : {});
    return s ? `/bens?${s}` : "/bens";
  };
  const estaLista = linkPagina(pagina);
  const plural = total === 1 ? "bem" : "bens";

  const ativos = <T extends { ativo: boolean }>(l: T[]) => l.filter((x) => x.ativo);
  const lista = linhas.length === 0 ? (
    <p className="rounded-xl border border-slate-200 bg-superficie p-5 text-sm">
      {filtrando ? "Nenhum bem encontrado com esses filtros." : "Nenhum bem cadastrado ainda."}
    </p>
  ) : (
    <Cartao className="overflow-hidden p-0 sm:p-0">
      <table className="w-full text-sm">
        <thead className="hidden text-xs text-slate-600 lg:table-header-group">
          <tr className="*:h-10 *:px-3 *:text-left *:font-normal">
            {editor && (
              <th scope="col" className="w-px">
                <span className="sr-only">Marcar</span>
              </th>
            )}
            <th scope="col">Patrimônio</th>
            <th scope="col">Descrição</th>
            <th scope="col">Categoria</th>
            <th scope="col">Setor</th>
            <th scope="col">Local</th>
            <th scope="col">
              <span className="sr-only">Situação</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((b) => {
            const st = rotuloStatus(b.status);
            const nPendencias = porBem.get(b.id)?.length ?? 0;
            return (
              // O link do número cobre a linha toda; a caixa de marcar fica por cima dele.
              <tr key={b.id} className="relative border-t border-slate-200 first:border-t-0 hover:bg-slate-100 has-checked:bg-blue-50 lg:first:border-t">
                {editor && (
                  <td className="relative z-[1] w-px p-0">
                    <MarcarBem id={b.id} rotulo={b.numero ?? b.codigo} />
                  </td>
                )}
                <td className="w-full max-w-0 px-3 py-2.5 lg:w-auto lg:max-w-none lg:py-2">
                  <div className="flex items-center gap-3">
                    <div className="hidden size-9 shrink-0 overflow-hidden rounded bg-slate-100 has-[img]:block lg:block">
                      {b.miniatura && (
                        // eslint-disable-next-line @next/next/no-img-element -- foto protegida por login
                        <img src={`/${b.miniatura}`} alt="" className="size-full object-cover" loading="lazy" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <Link href={comVoltar(`/bens/${b.id}`, estaLista)} className="font-medium text-slate-900 after:absolute after:inset-0">
                        {b.numero ??
                          (b.semPatrimonio ? (
                            <span className="text-slate-600">Sem patrimônio</span>
                          ) : (
                            <span className="text-amber-700">Não informado</span>
                          ))}
                      </Link>
                      <span className="ml-2 inline-block text-xs whitespace-nowrap text-slate-600 lg:ml-0 lg:block">{b.codigo}</span>
                      <p className="truncate lg:hidden">{b.nomeRede ? `${b.nomeRede} · ${b.descricao}` : b.descricao}</p>
                      <p className="truncate text-xs text-slate-600 lg:hidden">
                        {[b.categoria, b.local ?? "sem local", b.setor ?? "sem setor"].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="hidden w-[30%] max-w-0 px-3 lg:table-cell">
                  <p className="truncate text-slate-900" title={b.descricao}>
                    {b.descricao}
                  </p>
                  {b.nomeRede && <p className="truncate text-xs text-slate-600">{b.nomeRede}</p>}
                </td>
                {[b.categoria, b.setor, b.local].map((valor, i) => (
                  <td key={i} className="hidden max-w-44 truncate px-3 lg:table-cell" title={valor ?? undefined}>
                    {valor ?? <span className="text-slate-500">–</span>}
                  </td>
                ))}
                <td className="py-2 pr-3 pl-1 text-right">
                  <div className="flex flex-col items-end gap-1 whitespace-nowrap xl:flex-row xl:justify-end">
                    {b.outraOrigem && <Selo cor="azul">{b.outraOrigem}</Selo>}
                    {b.status !== "ativo" && <Selo cor={st.cor}>{st.rotulo}</Selo>}
                    {nPendencias > 0 && (
                      <Selo cor="amarelo">
                        {nPendencias} {nPendencias === 1 ? "pendência" : "pendências"}
                      </Selo>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Cartao>
  );

  return (
    <>
      <LembrarLista tela="/bens" url={estaLista} />
      <AvisoExcluido codigo={sp.excluido} />
      <div className="mb-4 flex items-start gap-3">
        <div className="flex-1">
          <Titulo descricao={`${total.toLocaleString("pt-BR")} ${plural} ${filtrando ? (total === 1 ? "encontrado" : "encontrados") : total === 1 ? "cadastrado" : "cadastrados"}`}>
            Bens
          </Titulo>
        </div>
        {editor && (
          <Link href={comVoltar("/bens/novo", estaLista)} className={classesBotao("primario")}>
            + Novo
          </Link>
        )}
      </div>

      <div className="mb-3">
        <FormFiltros key={queryDosFiltros(parametros)}>
          <div className="flex gap-2">
            <Input
              name="q"
              type="search"
              defaultValue={parametros.q}
              placeholder="Patrimônio, série, nome na rede, descrição…"
              aria-label="Buscar"
              autoComplete="off"
            />
            <button type="submit" className={cx(classesBotao("secundario"), "shrink-0")}>
              Buscar
            </button>
            {filtrando && (
              <Link href="/bens" className={cx(classesBotao("fantasma"), "shrink-0")}>
                Limpar
              </Link>
            )}
          </div>
          {/* Sete menus: o último ocupa duas colunas onde sobraria uma. */}
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
            <MenusFiltro parametros={parametros} opcoes={opcoes} />
            <Select name="pendentes" defaultValue={parametros.pendentes} aria-label="Pendências" className="col-span-2 xl:col-span-1">
              <option value="">Pendências</option>
              <option value="1">Com pendência</option>
            </Select>
          </div>
        </FormFiltros>
      </div>

      {editor ? (
        <SelecaoLote
          key={queryDosFiltros(parametros)}
          idsDaPagina={linhas.map((b) => b.id)}
          idsDeTodos={idsDeTodos}
          setores={ativos(opcoes.setores)}
          locais={ativos(opcoes.locais)}
        >
          {lista}
        </SelecaoLote>
      ) : (
        lista
      )}

      <Paginacao pagina={pagina} total={totalPaginas} link={linkPagina} className="mt-4" />
    </>
  );
}
