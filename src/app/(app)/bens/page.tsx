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
    <p className="py-10 text-center text-sm text-slate-600">
      {filtrando ? "Nenhum bem encontrado com esses filtros." : "Nenhum bem cadastrado ainda."}
    </p>
  ) : (
    <Cartao className="p-0 sm:p-0">
      <ul className="divide-y divide-slate-100">
        {linhas.map((b) => {
          const st = rotuloStatus(b.status);
          return (
            <li key={b.id} className="flex items-center">
              <MarcarBem id={b.id} rotulo={b.numero ?? b.codigo} />
              <Link href={comVoltar(`/bens/${b.id}`, estaLista)} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 hover:bg-slate-50">
                {b.miniatura && (
                  <div className="size-12 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                    {/* eslint-disable-next-line @next/next/no-img-element -- foto protegida por login */}
                    <img src={`/${b.miniatura}`} alt="" className="size-full object-cover" loading="lazy" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900">
                    {b.numero ??
                      (b.semPatrimonio ? (
                        <span className="text-slate-600">Sem patrimônio</span>
                      ) : (
                        <span className="text-amber-700">Patrimônio não informado</span>
                      ))}
                    <span className="ml-2 text-xs font-normal text-slate-400">{b.codigo}</span>
                  </p>
                  <p className="truncate text-sm text-slate-700">
                    {b.nomeRede ? `${b.nomeRede} · ${b.descricao}` : b.descricao}
                  </p>
                  <p className="truncate text-xs text-slate-600">
                    {[b.categoria, b.local ?? "sem local", b.setor].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {porBem.has(b.id) && (
                    <Selo cor="amarelo">
                      {porBem.get(b.id)!.length} {porBem.get(b.id)!.length === 1 ? "pendência" : "pendências"}
                    </Selo>
                  )}
                  {b.status !== "ativo" && <Selo cor={st.cor}>{st.rotulo}</Selo>}
                  {b.outraOrigem && <Selo cor="azul">{b.outraOrigem}</Selo>}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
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

      <Cartao className="mb-4">
        <FormFiltros key={queryDosFiltros(parametros)}>
          <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
            <Input
              name="q"
              type="search"
              defaultValue={parametros.q}
              placeholder="Patrimônio, série, nome na rede, descrição…"
              aria-label="Buscar"
              autoComplete="off"
            />
            <div className="flex gap-2">
              <button type="submit" className={cx(classesBotao("secundario"), "flex-1")}>
                Buscar
              </button>
              {filtrando && (
                <Link href="/bens" className={classesBotao("fantasma")}>
                  Limpar
                </Link>
              )}
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-4">
            <MenusFiltro parametros={parametros} opcoes={opcoes} />
            <Select name="pendentes" defaultValue={parametros.pendentes} aria-label="Pendências">
              <option value="">Com e sem pendência</option>
              <option value="1">Só com pendência</option>
            </Select>
          </div>
        </FormFiltros>
      </Cartao>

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

      {totalPaginas > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Páginas">
          {pagina > 1 ? (
            <Link href={linkPagina(pagina - 1)} className={classesBotao("secundario", true)}>
              ‹ Anterior
            </Link>
          ) : (
            <span />
          )}
          <span className="text-slate-600">
            Página {pagina} de {totalPaginas}
          </span>
          {pagina < totalPaginas ? (
            <Link href={linkPagina(pagina + 1)} className={classesBotao("secundario", true)}>
              Próxima ›
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
