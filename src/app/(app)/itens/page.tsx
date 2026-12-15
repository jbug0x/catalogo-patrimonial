import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { Cartao, classesBotao, cx, Input, Select, Selo, Titulo } from "@/components/ui";
import { exigirUsuario } from "@/lib/auth";
import {
  ITENS_POR_PAGINA,
  listarItens,
  locaisParaFiltro,
  type FiltrosItens,
} from "@/lib/consultas-itens";
import { ESTADOS } from "@/lib/itens";
import { FormFiltros } from "./form-filtros";

export const metadata: Metadata = { title: "Itens" };

const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function PaginaItens({ searchParams }: PageProps<"/itens">) {
  await exigirUsuario();
  const sp = await searchParams;

  const busca = um(sp.q).trim().slice(0, 100);
  const local = um(sp.local); // "setor:<id>" ou "sala:<id>"
  const estado = ESTADOS.find((e) => e.valor === um(sp.estado))?.valor;
  const pagina = Math.max(1, Math.trunc(Number(um(sp.pagina))) || 1);

  const [tipoLocal, idLocal] = local.split(":");
  const idValido = z.uuid().safeParse(idLocal).success;
  const filtros: FiltrosItens = {
    busca: busca || undefined,
    estado,
    setorId: tipoLocal === "setor" && idValido ? idLocal : undefined,
    salaId: tipoLocal === "sala" && idValido ? idLocal : undefined,
  };

  const [{ linhas, total }, locais] = await Promise.all([listarItens(filtros, pagina), locaisParaFiltro()]);
  const setoresFiltro = [...new Map(locais.map((l) => [l.setorId, l.setor])).entries()];
  const totalPaginas = Math.max(1, Math.ceil(total / ITENS_POR_PAGINA));
  const filtrando = Boolean(busca || local || estado);

  const linkPagina = (p: number) => {
    const q = new URLSearchParams();
    if (busca) q.set("q", busca);
    if (local) q.set("local", local);
    if (estado) q.set("estado", estado);
    if (p > 1) q.set("pagina", String(p));
    const s = q.toString();
    return s ? `/itens?${s}` : "/itens";
  };

  return (
    <>
      <div className="mb-4 flex items-start gap-3">
        <div className="flex-1">
          <Titulo descricao={`${total} ${total === 1 ? "item" : "itens"} ${filtrando ? (total === 1 ? "encontrado" : "encontrados") : total === 1 ? "cadastrado" : "cadastrados"}`}>
            Itens
          </Titulo>
        </div>
        <Link href="/itens/novo" className={classesBotao("primario")}>
          + Novo item
        </Link>
      </div>

      <Cartao className="mb-4">
        <FormFiltros>
          <div className="grid gap-2 sm:grid-cols-[1fr_14rem_10rem_auto]">
            <Input
              name="q"
              type="search"
              defaultValue={busca}
              placeholder="Buscar patrimônio, série ou descrição"
              aria-label="Buscar"
              autoComplete="off"
            />
            <Select name="local" defaultValue={local} aria-label="Filtrar por local">
              <option value="">Todos os locais</option>
              {setoresFiltro.map(([setorId, setor]) => (
                <optgroup key={setorId} label={setor}>
                  <option value={`setor:${setorId}`}>{setor}: todas as salas</option>
                  {locais
                    .filter((l) => l.setorId === setorId)
                    .map((l) => (
                      <option key={l.salaId} value={`sala:${l.salaId}`}>
                        {l.sala}
                      </option>
                    ))}
                </optgroup>
              ))}
            </Select>
            <Select name="estado" defaultValue={estado ?? ""} aria-label="Filtrar por estado">
              <option value="">Todos os estados</option>
              {ESTADOS.map((e) => (
                <option key={e.valor} value={e.valor}>
                  {e.rotulo}
                </option>
              ))}
            </Select>
            <div className="flex gap-2">
              <button type="submit" className={cx(classesBotao("secundario"), "flex-1")}>
                Buscar
              </button>
              {filtrando && (
                <Link href="/itens" className={classesBotao("fantasma")}>
                  Limpar
                </Link>
              )}
            </div>
          </div>
        </FormFiltros>
      </Cartao>

      {linhas.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">
          {filtrando ? "Nenhum item encontrado com esses filtros." : "Nenhum item cadastrado ainda."}
        </p>
      ) : (
        <Cartao className="p-0 sm:p-0">
          <ul className="divide-y divide-slate-100">
            {linhas.map((item) => {
              const e = ESTADOS.find((x) => x.valor === item.estado)!;
              return (
                <li key={item.id}>
                  <Link href={`/itens/${item.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50">
                    <div className="size-14 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                      {item.miniatura && (
                        // eslint-disable-next-line @next/next/no-img-element -- foto protegida por login
                        <img src={`/${item.miniatura}`} alt="" className="size-full object-cover" loading="lazy" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-900">{item.numPatrimonio}</p>
                      <p className="truncate text-sm text-slate-700">{item.descricao}</p>
                      <p className="truncate text-xs text-slate-500">
                        {item.setor} / {item.sala}
                      </p>
                    </div>
                    <Selo cor={e.cor}>{e.rotulo}</Selo>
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
