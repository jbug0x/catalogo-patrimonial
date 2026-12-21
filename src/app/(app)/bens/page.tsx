import type { Metadata } from "next";
import Link from "next/link";
import { Cartao, classesBotao, cx, Input, Select, Selo, Titulo } from "@/components/ui";
import { exigirUsuario } from "@/lib/auth";
import { ORIGENS, rotuloStatus, STATUS } from "@/lib/bens";
import { BENS_POR_PAGINA, lerFiltros, listarBens, opcoesDeCadastro, queryDosFiltros } from "@/lib/consultas-bens";
import { podeEditar } from "@/lib/perfis";
import { FormFiltros } from "./form-filtros";

export const metadata: Metadata = { title: "Bens" };

export default async function PaginaBens({ searchParams }: PageProps<"/bens">) {
  const usuario = await exigirUsuario();
  const sp = await searchParams;
  const { filtros, parametros } = lerFiltros(sp);
  const pagina = Math.max(1, Math.trunc(Number(sp.pagina)) || 1);

  const [{ linhas, total }, opcoes] = await Promise.all([listarBens(filtros, pagina), opcoesDeCadastro(false)]);
  const totalPaginas = Math.max(1, Math.ceil(total / BENS_POR_PAGINA));
  const filtrando = Object.values(parametros).some(Boolean);
  const linkPagina = (p: number) => {
    const s = queryDosFiltros(parametros, p > 1 ? { pagina: String(p) } : {});
    return s ? `/bens?${s}` : "/bens";
  };
  const plural = total === 1 ? "bem" : "bens";

  return (
    <>
      <div className="mb-4 flex items-start gap-3">
        <div className="flex-1">
          <Titulo descricao={`${total.toLocaleString("pt-BR")} ${plural} ${filtrando ? (total === 1 ? "encontrado" : "encontrados") : total === 1 ? "cadastrado" : "cadastrados"}`}>
            Bens
          </Titulo>
        </div>
        {podeEditar(usuario.perfil) && (
          <Link href="/bens/novo" className={classesBotao("primario")}>
            + Novo
          </Link>
        )}
      </div>

      <Cartao className="mb-4">
        <FormFiltros>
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
          <div className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-5">
            <Select name="categoria" defaultValue={parametros.categoria} aria-label="Categoria">
              <option value="">Todas as categorias</option>
              {opcoes.categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </Select>
            <Select name="local" defaultValue={parametros.local} aria-label="Local">
              <option value="">Todos os locais</option>
              <option value="sem">Sem local</option>
              {opcoes.locais.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nome}
                </option>
              ))}
            </Select>
            <Select name="setor" defaultValue={parametros.setor} aria-label="Setor">
              <option value="">Todos os setores</option>
              <option value="sem">Sem setor</option>
              {opcoes.setores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </Select>
            <Select name="status" defaultValue={parametros.status} aria-label="Status">
              <option value="">Todos os status</option>
              {STATUS.map((s) => (
                <option key={s.valor} value={s.valor}>
                  {s.rotulo}
                </option>
              ))}
            </Select>
            <Select name="origem" defaultValue={parametros.origem} aria-label="Origem">
              <option value="">Todas as origens</option>
              {ORIGENS.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </Select>
          </div>
        </FormFiltros>
      </Cartao>

      {linhas.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">
          {filtrando ? "Nenhum bem encontrado com esses filtros." : "Nenhum bem cadastrado ainda."}
        </p>
      ) : (
        <Cartao className="p-0 sm:p-0">
          <ul className="divide-y divide-slate-100">
            {linhas.map((b) => {
              const st = rotuloStatus(b.status);
              return (
                <li key={b.id}>
                  <Link href={`/bens/${b.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50">
                    {b.miniatura && (
                      <div className="size-12 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                        {/* eslint-disable-next-line @next/next/no-img-element -- foto protegida por login */}
                        <img src={`/${b.miniatura}`} alt="" className="size-full object-cover" loading="lazy" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-900">
                        {b.numero ?? <span className="text-amber-700">Sem patrimônio</span>}
                        <span className="ml-2 text-xs font-normal text-slate-400">{b.codigo}</span>
                      </p>
                      <p className="truncate text-sm text-slate-700">
                        {b.nomeRede ? `${b.nomeRede} · ${b.descricao}` : b.descricao}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {[b.categoria, b.local ?? "sem local", b.setor].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {b.status !== "ativo" && <Selo cor={st.cor}>{st.rotulo}</Selo>}
                      {b.origem === "sebrae" && <Selo cor="azul">Sebrae</Selo>}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Cartao>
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
