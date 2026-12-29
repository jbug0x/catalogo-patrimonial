import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";
import { Cartao, classesBotao, cx, Selo } from "@/components/ui";
import { exigirUsuario } from "@/lib/auth";
import { rotuloConservacao, rotuloStatus } from "@/lib/bens";
import { distribuir } from "@/lib/colunas";
import { obterBem } from "@/lib/consultas-bens";
import { db } from "@/db";
import { TIPOS_PENDENCIA } from "@/lib/pendencias";
import { painelDePendencias } from "@/lib/pendencias-bd";
import { ehAdministrador, podeEditar } from "@/lib/perfis";
import { comVoltar, lerVoltar, nomeDoVoltar } from "@/lib/voltar";
import { Dados, type Dado } from "./dados";
import { alturaDoHistorico, Historico, itensDoHistorico, quantosCabem } from "./historico";

export const metadata: Metadata = { title: "Bem" };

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

  const titulo = principal?.numero ?? bem.computador?.nomeRede ?? bem.descricao;
  const subtitulo = [bem.computador?.nomeRede, bem.descricao].filter((x) => x && x !== titulo).join(" · ");

  const naLista = (filtro: "setor" | "local", valor: string | null, nome: string | null) =>
    valor && (
      <Link href={`/bens?${filtro}=${valor}`} className="text-blue-700 hover:underline" title={`Ver os bens deste ${filtro}`}>
        {nome}
      </Link>
    );
  const dados: Dado[] = [
    { rotulo: "Setor", valor: naLista("setor", bem.setorId, bem.setor) },
    { rotulo: "Local", valor: naLista("local", bem.localId, bem.local) },
    { rotulo: "Categoria", valor: bem.categoria },
    { rotulo: "Conservação", valor: rotuloConservacao(bem.conservacao) },
    { rotulo: "Marca", valor: bem.marca },
    { rotulo: "Modelo", valor: bem.modelo },
    { rotulo: "Nº de série", valor: bem.numSerie },
    { rotulo: "Origem", valor: bem.origem },
  ];
  if (secundarios.length) {
    dados.push({
      rotulo: "Outros números",
      largo: true,
      valor: (
        <span className="flex flex-wrap justify-end gap-1.5">
          {secundarios.map((n) => (
            <span key={n.numero} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs" title={n.ok ? (n.formato ?? undefined) : "Fora do padrão"}>
              {n.numero}
            </span>
          ))}
        </span>
      ),
    });
  }
  if (bem.usadoPor.length) {
    dados.push({
      rotulo: "Monitor de",
      largo: true,
      valor: bem.usadoPor.map((p, i) => (
        <span key={p.id}>
          {i > 0 && ", "}
          <Link href={comVoltar(`/bens/${p.id}`, voltar)} className="text-blue-700 underline">
            {p.nomeRede ?? "computador"}
          </Link>
        </span>
      )),
    });
  }
  if (bem.observacao) dados.push({ rotulo: "Observação", largo: true, valor: bem.observacao });

  const historico = itensDoHistorico(bem);
  const alturaDados = 60 + (4 + dados.length - 8) * 42;
  // Alturas aproximadas, em pixels: só servem para equilibrar as duas colunas.
  const { esquerda, direita } = distribuir(
    [
      ...(bem.computador
        ? [
            {
              altura: 230 + bem.computador.monitores.length * 24,
              quadro: (
                <Quadro key="pc" titulo="Computador">
                  <Dados
                    colunas={false}
                    dados={[
                      { rotulo: "Nome na rede", valor: bem.computador.nomeRede },
                      { rotulo: "Guichê", valor: bem.computador.guiche },
                      { rotulo: "Licença", valor: bem.computador.licenca },
                      {
                        rotulo: "Monitor secundário",
                        valor: (
                          <div className="space-y-1">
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
                          </div>
                        ),
                      },
                    ]}
                  />
                </Quadro>
              ),
            },
          ]
        : []),
      ...(bem.fotos.length
        ? [
            {
              altura: 20 + Math.ceil(bem.fotos.length / 2) * 200,
              quadro: (
                <Cartao key="fotos" className="p-2 sm:p-2">
                  <ul className="grid grid-cols-2 gap-2">
                    {bem.fotos.map((f) => (
                      // Número ímpar: a primeira ocupa a linha toda.
                      <li key={f.chave} className="h-48 first:nth-last-[odd]:col-span-2">
                        <a href={`/${f.chave}`} target="_blank" rel="noreferrer" className="block size-full overflow-hidden rounded-lg bg-slate-100">
                          {/* eslint-disable-next-line @next/next/no-img-element -- foto protegida por login */}
                          <img src={`/${bem.fotos.length % 2 && f === bem.fotos[0] ? f.chave : f.chaveMiniatura}`} alt="Foto do bem" className="size-full object-cover" loading="lazy" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </Cartao>
              ),
            },
          ]
        : []),
      ...(bem.origemPlanilha
        ? [
            {
              altura: 130 + bem.origemPlanilha.observacoes.length * 22,
              quadro: (
                <Quadro key="planilha" titulo="Origem na planilha">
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
                </Quadro>
              ),
            },
          ]
        : []),
    ],
    alturaDados,
    alturaDoHistorico(historico),
  );
  const soma = (l: { altura: number }[]) => l.reduce((t, x) => t + x.altura, 0);
  const visiveis = quantosCabem(historico, alturaDados + soma(esquerda) - soma(direita));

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

      <header className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
            {principal ? "Patrimônio" : bem.semPatrimonio ? "Sem patrimônio" : "Patrimônio não informado"} · {bem.codigo}
            <Selo cor={status.cor}>{status.rotulo}</Selo>
            {principal && !principal.ok && <Selo cor="vermelho">Fora do padrão</Selo>}
          </p>
          <h1 className="mt-1 text-4xl leading-tight font-light tracking-[-0.045em] break-words text-slate-900 sm:text-5xl">{titulo}</h1>
          {subtitulo && <p className="mt-1.5 text-slate-800">{subtitulo}</p>}
        </div>
        {editor && (
          <div className="flex gap-2">
            {ehAdministrador(usuario.perfil) && (
              <Link href={comVoltar(`/bens/${bem.id}/excluir`, voltar)} className={classesBotao("perigo")}>
                Excluir
              </Link>
            )}
            <Link href={comVoltar(`/bens/${bem.id}/mover`, voltar)} className={classesBotao("secundario")}>
              Mover
            </Link>
            <Link href={comVoltar(`/bens/${bem.id}/editar`, voltar)} className={classesBotao("primario")}>
              Editar
            </Link>
          </div>
        )}
      </header>

      {pendencias.length > 0 && (
        <section className="mb-2 rounded-xl border border-amber-300 bg-amber-50 px-4 text-sm text-amber-950 sm:px-5" aria-label="Pendências">
          <ul className="divide-y divide-amber-200">
            {pendencias.map((p) => {
              const outros = p.bemIds.filter((x) => x !== id);
              const mover = p.tipo === "sem_setor" || p.tipo === "sem_localizacao";
              return (
                <li key={p.chave} className="flex items-center gap-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{TIPOS_PENDENCIA[p.tipo]}</p>
                    {(outros.length > 0 || p.numero) && <p className="break-words text-amber-900">{p.descricao}</p>}
                    {p.sugestao && <p className="text-xs">Sugestão: {p.sugestao}</p>}
                    {outros.length > 0 && (
                      <p className="flex flex-wrap gap-x-3">
                        {outros.map((o) => (
                          <Link key={o} href={comVoltar(`/bens/${o}`, voltar)} className="underline">
                            {painel.bens.get(o)?.codigo} · {painel.bens.get(o)?.rotulo}
                          </Link>
                        ))}
                      </p>
                    )}
                  </div>
                  {editor && (
                    <Link href={comVoltar(`/bens/${id}/${mover ? "mover" : "editar"}`, voltar)} className={cx(classesBotao("secundario", true), "shrink-0")}>
                      {mover ? "Informar" : "Corrigir"}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="grid gap-2 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-2">
          <Quadro titulo="Dados do bem" esticar>
            <Dados dados={dados} />
          </Quadro>
          {esquerda.map((x) => x.quadro)}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          {direita.map((x) => x.quadro)}
          <Quadro titulo="Histórico" esticar>
            <Historico itens={historico} visiveis={visiveis} />
          </Quadro>
        </div>
      </div>
    </>
  );
}

function Quadro({ titulo, esticar = false, children }: { titulo: string; esticar?: boolean; children: ReactNode }) {
  return (
    <Cartao className={cx("flex flex-col", esticar && "flex-1")}>
      <h2 className="mb-3 text-sm font-semibold text-slate-900">{titulo}</h2>
      {children}
    </Cartao>
  );
}
