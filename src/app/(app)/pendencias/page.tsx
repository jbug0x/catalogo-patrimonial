import type { Metadata } from "next";
import Link from "next/link";
import { Cartao, classesBotao, cx, Titulo } from "@/components/ui";
import { db } from "@/db";
import { exigirUsuario } from "@/lib/auth";
import { resumirPendencias, TIPOS_PENDENCIA, type TipoPendencia } from "@/lib/pendencias";
import { painelDePendencias } from "@/lib/pendencias-bd";
import { opcoesDeCadastro } from "@/lib/consultas-bens";
import { podeEditar } from "@/lib/perfis";
import { comVoltar } from "@/lib/voltar";
import { LembrarLista } from "@/components/lembrar-lista";
import { AvisoExcluido } from "../bens/aviso-excluido";
import { MarcarBem, SelecaoLote, type CampoLote } from "../bens/selecao-lote";

export const metadata: Metadata = { title: "Pendências" };

const POR_PAGINA = 50;

/** Pendências que dá para resolver em lote, com o campo que as resolve primeiro. */
const CAMPOS_EM_LOTE: Partial<Record<TipoPendencia, CampoLote[]>> = {
  sem_patrimonio: ["semPatrimonio"],
  sem_setor: ["setor", "local", "conservacao"],
  sem_localizacao: ["local", "setor", "conservacao"],
  sem_conservacao: ["conservacao", "setor", "local"],
  computador_monitor_nao_informado: ["temMonitor"],
  computador_sem_monitor: ["temMonitor"],
  monitor_nao_identificado: ["temMonitor"],
};

export default async function PaginaPendencias({ searchParams }: PageProps<"/pendencias">) {
  const usuario = await exigirUsuario();
  const sp = await searchParams;
  const { pendencias, porBem, bens } = await painelDePendencias(db);
  const resumo = resumirPendencias(pendencias);
  // Um tipo já zerado continua aberto: quem acabou de resolver em lote vê o resultado.
  const pedido = typeof sp.tipo === "string" && Object.hasOwn(TIPOS_PENDENCIA, sp.tipo) ? (sp.tipo as TipoPendencia) : undefined;
  const tipo = resumo.length ? (pedido ?? (resumo[0].tipo as TipoPendencia)) : undefined;
  const doTipo = pendencias.filter((p) => p.tipo === tipo);
  const totalPaginas = Math.max(1, Math.ceil(doTipo.length / POR_PAGINA));
  const pagina = Math.min(totalPaginas, Math.max(1, Math.trunc(Number(sp.pagina)) || 1));
  const editor = podeEditar(usuario.perfil);
  const acao = tipo === "sem_setor" || tipo === "sem_localizacao" ? "mover" : "editar";

  const voltar = tipo && `/pendencias?tipo=${tipo}${pagina > 1 ? `&pagina=${pagina}` : ""}`;
  const salvo = typeof sp.salvo === "string" && typeof sp.bem === "string" ? bens.get(sp.bem) : undefined;
  const restantes = salvo ? (porBem.get(salvo.id)?.length ?? 0) : 0;
  const aviso = salvo && (
    <p role="status" className="sticky top-16 z-[5] mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
      Salvo:{" "}
      <Link href={comVoltar(`/bens/${salvo.id}`, voltar)} className="font-medium underline">
        {salvo.codigo} · {salvo.rotulo}
      </Link>
      {restantes ? `. Ainda tem ${restantes} ${restantes === 1 ? "pendência" : "pendências"}.` : ". Sem pendências."}
    </p>
  );

  if (!tipo) {
    return (
      <>
        <Titulo>Pendências</Titulo>
        {aviso}
        <AvisoExcluido codigo={sp.excluido} />
        <p className="text-sm text-emerald-700">Nenhuma pendência. Está tudo preenchido e sem conflito.</p>
      </>
    );
  }

  const campos = editor ? CAMPOS_EM_LOTE[tipo] : undefined;
  const opcoes = campos ? await opcoesDeCadastro() : null;
  const daPagina = doTipo.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
  const lista = (
    <Cartao className="p-0 sm:p-0">
      <h2 className="px-4 pt-4 pb-2 font-bold text-slate-900">
        {TIPOS_PENDENCIA[tipo]} ({doTipo.length})
      </h2>
      {doTipo.length === 0 && <p className="px-4 pb-4 text-sm text-emerald-700">Nenhuma pendência deste tipo.</p>}
      <ul className="divide-y divide-slate-100">
        {daPagina.map((p) => (
          <li key={p.chave} className={cx("flex items-start gap-3 py-2.5 pr-4 text-sm", !campos && "pl-4")}>
            {campos && <MarcarBem id={p.bemIds[0]} rotulo={bens.get(p.bemIds[0])?.codigo ?? ""} />}
            <div className="min-w-0 flex-1">
              <p className="break-words text-slate-800">{p.descricao}</p>
              {p.sugestao && <p className="text-xs text-blue-800">💡 {p.sugestao}</p>}
              <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs">
                {[...new Set(p.bemIds)].map((id) => (
                  <Link key={id} href={comVoltar(`/bens/${id}`, voltar)} className="text-blue-700 underline">
                    {bens.get(id)?.numeros.find((n) => n.tipo === "principal")?.numero ?? bens.get(id)?.codigo}
                    {p.bemIds.length > 1 && ` (${bens.get(id)?.codigo})`}
                  </Link>
                ))}
              </p>
            </div>
            {editor && (
              <Link href={comVoltar(`/bens/${p.bemIds[0]}/${acao}`, voltar)} className={cx(classesBotao("secundario", true), "shrink-0")}>
                {acao === "mover" ? "Informar" : "Corrigir"}
              </Link>
            )}
          </li>
        ))}
      </ul>
      {totalPaginas > 1 && (
        <nav className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm" aria-label="Páginas">
          {pagina > 1 ? (
            <Link href={`/pendencias?tipo=${tipo}&pagina=${pagina - 1}`} className={classesBotao("secundario", true)}>
              ‹ Anterior
            </Link>
          ) : (
            <span />
          )}
          <span className="text-slate-600">
            Página {pagina} de {totalPaginas}
          </span>
          {pagina < totalPaginas ? (
            <Link href={`/pendencias?tipo=${tipo}&pagina=${pagina + 1}`} className={classesBotao("secundario", true)}>
              Próxima ›
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </Cartao>
  );

  return (
    <>
      <LembrarLista tela="/pendencias" url={voltar!} />
      <Titulo
        descricao={`${pendencias.length.toLocaleString("pt-BR")} em ${porBem.size.toLocaleString("pt-BR")} ${porBem.size === 1 ? "bem" : "bens"}. Somem sozinhas quando o bem é corrigido.`}
      >
        Pendências
      </Titulo>
      {aviso}
      <AvisoExcluido codigo={sp.excluido} />
      <div className="grid gap-4 lg:grid-cols-[19rem_1fr] lg:items-start">
        <Cartao className="p-2 sm:p-2">
          <nav aria-label="Tipos de pendência">
            <ul>
              {resumo.map((r) => (
                <li key={r.tipo}>
                  <Link
                    href={`/pendencias?tipo=${r.tipo}`}
                    aria-current={r.tipo === tipo ? "page" : undefined}
                    className={cx(
                      "flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm",
                      r.tipo === tipo ? "bg-amber-100 font-medium text-amber-950" : "text-slate-700 hover:bg-slate-50",
                    )}
                  >
                    <span className="flex-1">{r.rotulo}</span>
                    <span className="tabular-nums">{r.total}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </Cartao>

        <div className="min-w-0">
          {campos && opcoes ? (
            <SelecaoLote
              key={tipo}
              campos={campos}
              idsDaPagina={daPagina.map((p) => p.bemIds[0])}
              idsDeTodos={doTipo.map((p) => p.bemIds[0])}
              setores={opcoes.setores}
              locais={opcoes.locais}
            >
              {lista}
            </SelecaoLote>
          ) : (
            lista
          )}
        </div>
      </div>
    </>
  );
}
