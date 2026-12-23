import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Cartao, classesBotao, classesTitulo, cx, Selo } from "@/components/ui";
import { exigirUsuario } from "@/lib/auth";
import { formatarData, rotuloConservacao, rotuloOrigem, rotuloStatus } from "@/lib/bens";
import { obterBem } from "@/lib/consultas-bens";
import { db } from "@/db";
import { FORMATOS } from "@/lib/patrimonio";
import { TIPOS_PENDENCIA } from "@/lib/pendencias";
import { painelDePendencias } from "@/lib/pendencias-bd";
import { ehAdministrador, podeEditar } from "@/lib/perfis";
import { comVoltar, lerVoltar, nomeDoVoltar } from "@/lib/voltar";

export const metadata: Metadata = { title: "Bem" };

type Mudancas = Record<string, unknown> | null;

const texto = (v: unknown) => (v === null || v === undefined || v === "" ? "(vazio)" : Array.isArray(v) ? v.join(", ") || "(vazio)" : String(v));

function descreverEvento(acao: string, antes: Mudancas, depois: Mudancas): string[] {
  switch (acao) {
    case "criar":
      return ["Cadastrado"];
    case "mover":
      return ["Movimentado"];
    case "editar":
      return Object.keys(depois ?? {}).map((campo) => `${campo}: ${texto(antes?.[campo])} → ${texto(depois?.[campo])}`);
    default:
      return [acao];
  }
}

const AVISOS: Record<string, string> = {
  criado: "Bem cadastrado.",
  editado: "Alterações salvas.",
  movido: "Movimentação registrada.",
};

export default async function PaginaBem({ params, searchParams }: PageProps<"/bens/[id]">) {
  const usuario = await exigirUsuario();
  const { id } = await params;
  const { salvo, voltar: voltarPara } = await searchParams;
  const voltar = lerVoltar(voltarPara);
  if (!z.uuid().safeParse(id).success) notFound();

  const [bem, painel] = await Promise.all([obterBem(id), painelDePendencias(db)]);
  if (!bem) notFound();

  const principal = bem.numeros.find((n) => n.tipo === "principal");
  const secundarios = bem.numeros.filter((n) => n.tipo === "secundario");
  const pendencias = painel.porBem.get(id) ?? [];
  const status = rotuloStatus(bem.status);
  const editor = podeEditar(usuario.perfil);
  const aviso = typeof salvo === "string" ? AVISOS[salvo] : undefined;

  const dados: [string, string | null][] = [
    ["Categoria", bem.categoria],
    ["Marca", bem.marca],
    ["Modelo", bem.modelo],
    ["Nº de série", bem.numSerie],
    ["Local", bem.local],
    ["Setor", bem.setor],
    ["Origem", rotuloOrigem(bem.origem)],
    ["Conservação", rotuloConservacao(bem.conservacao)],
  ];

  return (
    <>
      <Link href={voltar ?? "/bens"} className="mb-3 inline-block text-sm text-blue-700">
        ‹ {nomeDoVoltar(voltar)}
      </Link>

      {aviso && (
        <div role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          <span>{aviso}</span>
          {salvo === "criado" && (
            <Link href={comVoltar("/bens/novo", voltar)} className="font-medium underline">
              Cadastrar outro bem
            </Link>
          )}
        </div>
      )}

      <header className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-600">
            {principal ? "Patrimônio" : bem.semPatrimonio ? "Sem patrimônio" : "Patrimônio não informado"} · {bem.codigo}
          </p>
          <h1 className={cx(classesTitulo, "break-all")}>
            {principal?.numero ?? bem.computador?.nomeRede ?? bem.descricao}
          </h1>
          <p className="mt-1 text-slate-700">
            {bem.computador?.nomeRede && principal ? `${bem.computador.nomeRede} · ` : ""}
            {bem.descricao}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Selo cor={status.cor}>{status.rotulo}</Selo>
            {principal && principal.formato !== "padrao" && (
              <Selo cor={principal.formato === "fora_padrao" ? "vermelho" : "cinza"}>{FORMATOS[principal.formato]}</Selo>
            )}
          </div>
        </div>
        {editor && (
          <div className="flex gap-2">
            <Link href={comVoltar(`/bens/${bem.id}/mover`, voltar)} className={classesBotao("secundario", true)}>
              Mover
            </Link>
            <Link href={comVoltar(`/bens/${bem.id}/editar`, voltar)} className={classesBotao("secundario", true)}>
              Editar
            </Link>
            {ehAdministrador(usuario.perfil) && (
              <Link href={comVoltar(`/bens/${bem.id}/excluir`, voltar)} className={classesBotao("perigo", true)}>
                Excluir
              </Link>
            )}
          </div>
        )}
      </header>

      {pendencias.length > 0 && (
        <section className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4" aria-labelledby="titulo-pendencias">
          <h2 id="titulo-pendencias" className="font-bold text-amber-950">
            {pendencias.length === 1 ? "1 pendência" : `${pendencias.length} pendências`}
          </h2>
          <ul className="mt-2 space-y-2 text-sm text-amber-950">
            {pendencias.map((p) => {
              const outros = p.bemIds.filter((x) => x !== id);
              const mover = p.tipo === "sem_setor" || p.tipo === "sem_localizacao";
              return (
                <li key={p.chave}>
                  <p>
                    <b className="font-medium">{TIPOS_PENDENCIA[p.tipo]}</b>
                    {editor && (
                      <Link href={comVoltar(`/bens/${id}/${mover ? "mover" : "editar"}`, voltar)} className="ml-2 text-blue-800 underline">
                        {mover ? "Informar" : "Corrigir"}
                      </Link>
                    )}
                  </p>
                  {(outros.length > 0 || p.numero) && <p className="text-amber-900">{p.descricao}</p>}
                  {p.sugestao && <p className="text-xs text-blue-900">💡 {p.sugestao}</p>}
                  {outros.length > 0 && (
                    <p className="flex flex-wrap gap-x-3">
                      {outros.map((o) => (
                        <Link key={o} href={comVoltar(`/bens/${o}`, voltar)} className="text-blue-800 underline">
                          {painel.bens.get(o)?.codigo} · {painel.bens.get(o)?.rotulo}
                        </Link>
                      ))}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-4">
          {bem.fotos.length > 0 && (
            <Cartao className="p-2 sm:p-2">
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {bem.fotos.map((f) => (
                  <li key={f.chave}>
                    <a href={`/${f.chave}`} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden rounded-lg bg-slate-100">
                      {/* eslint-disable-next-line @next/next/no-img-element -- foto protegida por login */}
                      <img src={`/${f.chaveMiniatura}`} alt="Foto do bem" className="size-full object-cover" loading="lazy" />
                    </a>
                  </li>
                ))}
              </ul>
            </Cartao>
          )}

          <Cartao>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              {dados.map(([rotulo, valor]) => (
                <div key={rotulo}>
                  <dt className="text-slate-600">{rotulo}</dt>
                  <dd className="mt-0.5 break-words text-slate-900">{valor || "—"}</dd>
                </div>
              ))}
              {secundarios.length > 0 && (
                <div className="col-span-2">
                  <dt className="text-slate-600">Outros números (antigos/secundários)</dt>
                  <dd className="mt-0.5 flex flex-wrap gap-1.5">
                    {secundarios.map((n) => (
                      <span key={n.numero} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800" title={FORMATOS[n.formato]}>
                        {n.numero}
                      </span>
                    ))}
                  </dd>
                </div>
              )}
              <div className="col-span-2">
                <dt className="text-slate-600">Observação</dt>
                <dd className="mt-0.5 whitespace-pre-wrap text-slate-900">{bem.observacao || "—"}</dd>
              </div>
            </dl>
          </Cartao>

          {bem.computador && (
            <Cartao>
              <h2 className="mb-3 font-bold text-slate-900">Computador</h2>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div>
                  <dt className="text-slate-600">Nome na rede</dt>
                  <dd className="mt-0.5 font-mono text-slate-900">{bem.computador.nomeRede || "—"}</dd>
                </div>
                <div>
                  <dt className="text-slate-600">Guichê</dt>
                  <dd className="mt-0.5 text-slate-900">{bem.computador.guiche || "—"}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-slate-600">Licença</dt>
                  <dd className="mt-0.5 break-all text-slate-900">{bem.computador.licenca || "—"}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-slate-600">Monitor secundário</dt>
                  <dd className="mt-1 space-y-1">
                    {bem.computador.monitores.length === 0 && (
                      <p className="text-slate-900">
                        {bem.computador.temMonitor === null
                          ? "Não informado"
                          : !bem.computador.temMonitor
                            ? "Não tem"
                            : bem.computador.monitorMesmoPatrimonio
                              ? "Tem, com o mesmo patrimônio do computador"
                              : bem.computador.monitorSemPatrimonio
                                ? "Tem, sem patrimônio"
                                : "Tem, mas não cadastrado"}
                      </p>
                    )}
                    {bem.computador.monitores.map((m) =>
                      m.monitorId ? (
                        <Link key={m.id} href={comVoltar(`/bens/${m.monitorId}`, voltar)} className="block text-blue-700 underline">
                          {m.numero ?? m.codigo} · {m.descricao}
                        </Link>
                      ) : (
                        <p key={m.id} className="text-amber-800">
                          Sem vínculo · informado: <span className="font-mono">{m.valorOriginal || "(vazio)"}</span>
                          {editor && (
                            <Link href={comVoltar(`/bens/novo?monitorDe=${bem.id}&vinculo=${m.id}`, voltar)} className="ml-2 text-blue-700 underline">
                              Cadastrar este monitor
                            </Link>
                          )}
                        </p>
                      ),
                    )}
                    {editor && bem.computador.temMonitor !== false && !bem.computador.monitorMesmoPatrimonio && !bem.computador.monitores.some((m) => !m.monitorId) && (
                      <Link href={comVoltar(`/bens/novo?monitorDe=${bem.id}`, voltar)} className="block text-blue-700 underline">
                        + Cadastrar monitor deste computador
                      </Link>
                    )}
                  </dd>
                </div>
              </dl>
            </Cartao>
          )}

          {bem.usadoPor.length > 0 && (
            <Cartao>
              <p className="text-sm text-slate-700">
                Monitor de:{" "}
                {bem.usadoPor.map((p, i) => (
                  <span key={p.id}>
                    {i > 0 && ", "}
                    <Link href={comVoltar(`/bens/${p.id}`, voltar)} className="text-blue-700 underline">
                      {p.nomeRede ?? "computador"}
                    </Link>
                  </span>
                ))}
              </p>
            </Cartao>
          )}

          {bem.origemPlanilha && (
            <Cartao>
              <h2 className="font-bold text-slate-900">Origem na planilha</h2>
              <p className="mt-1 text-sm text-slate-700">
                Aba <b>{bem.origemPlanilha.aba}</b>, linha {bem.origemPlanilha.linha}.
              </p>
              {bem.origemPlanilha.observacoes.length > 0 && (
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-amber-800">
                  {bem.origemPlanilha.observacoes.map((o) => (
                    <li key={o}>{o}</li>
                  ))}
                </ul>
              )}
              <details className="mt-2 text-sm">
                <summary className="cursor-pointer text-blue-700">Ver valores originais</summary>
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                  {Object.entries(bem.origemPlanilha.dados as Record<string, string>).map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="text-slate-600">{k}</dt>
                      <dd className="font-mono break-all text-slate-900">{v || "—"}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            </Cartao>
          )}
        </div>

        <div className="space-y-4">
          <Cartao>
            <h2 className="mb-3 font-bold text-slate-900">Movimentações</h2>
            {bem.movimentacoes.length === 0 ? (
              <p className="text-sm text-slate-600">Nenhuma movimentação.</p>
            ) : (
              <ol className="space-y-3 text-sm">
                {bem.movimentacoes.map((m) => (
                  <li key={m.id} className="border-l-2 border-blue-200 pl-3">
                    {(m.deLocal !== m.paraLocal) && (
                      <p className="text-slate-800">Local: {m.deLocal ?? "(sem local)"} → {m.paraLocal ?? "(sem local)"}</p>
                    )}
                    {(m.deSetor !== m.paraSetor) && (
                      <p className="text-slate-800">Setor: {m.deSetor ?? "(sem setor)"} → {m.paraSetor ?? "(sem setor)"}</p>
                    )}
                    <p className="text-slate-600">Motivo: {m.motivo}</p>
                    <p className="text-xs text-slate-600">
                      {m.usuario ?? "—"} · {formatarData(m.criadoEm)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Cartao>

          <Cartao>
            <h2 className="mb-3 font-bold text-slate-900">Histórico de alterações</h2>
            <ol className="space-y-3 text-sm">
              {bem.eventos.map((e) => (
                <li key={e.id} className="border-l-2 border-slate-200 pl-3">
                  {descreverEvento(e.acao, e.antes as Mudancas, e.depois as Mudancas).map((linha, i) => (
                    <p key={i} className="break-words text-slate-800">
                      {linha}
                    </p>
                  ))}
                  <p className="text-xs text-slate-600">
                    {e.usuario ?? "sistema"} · {formatarData(e.criadoEm)}
                  </p>
                </li>
              ))}
              {bem.importacaoId && (
                <li className="border-l-2 border-slate-200 pl-3">
                  <p className="text-slate-800">
                    Importado da planilha{" "}
                    <Link href={`/admin/importar/${bem.importacaoId}`} className="text-blue-700 underline">
                      (ver importação)
                    </Link>
                  </p>
                  <p className="text-xs text-slate-600">{formatarData(bem.criadoEm)}</p>
                </li>
              )}
              {!bem.importacaoId && bem.eventos.length === 0 && <li className="text-slate-600">Sem registros.</li>}
            </ol>
          </Cartao>
        </div>
      </div>
    </>
  );
}
