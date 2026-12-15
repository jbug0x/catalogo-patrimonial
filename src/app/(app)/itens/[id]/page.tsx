import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Cartao, classesBotao, Selo } from "@/components/ui";
import { exigirUsuario } from "@/lib/auth";
import { obterItem } from "@/lib/consultas-itens";
import { ESTADOS, formatarData } from "@/lib/itens";

export const metadata: Metadata = { title: "Item" };

type Detalhes = Record<string, unknown> | null;

function descreverEvento(acao: string, detalhes: Detalhes) {
  const d = detalhes ?? {};
  switch (acao) {
    case "criado":
      return [`Cadastrado em ${d.local ?? "?"}`];
    case "movido":
      return [`Movido de ${d.de} para ${d.para}`];
    case "foto_adicionada":
      return [`${d.quantidade} foto(s) adicionada(s)`];
    case "foto_removida":
      return [`${d.quantidade} foto(s) removida(s)`];
    case "editado":
      return Object.entries(d as Record<string, { de: string | null; para: string | null }>).map(
        ([campo, v]) => `${campo}: ${v.de || "(vazio)"} → ${v.para || "(vazio)"}`,
      );
    default:
      return [acao];
  }
}

export default async function PaginaItem({ params, searchParams }: PageProps<"/itens/[id]">) {
  await exigirUsuario();
  const { id } = await params;
  const { salvo } = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();

  const item = await obterItem(id);
  if (!item) notFound();
  const estado = ESTADOS.find((e) => e.valor === item.estado)!;

  const dados: [string, string | null][] = [
    ["Nº de série", item.numSerie],
    ["Categoria", item.categoria],
    ["Setor", item.setor],
    ["Sala", item.sala],
  ];

  return (
    <>
      <Link href="/itens" className="mb-3 inline-block text-sm text-blue-700">
        ‹ Itens
      </Link>

      {salvo && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center gap-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
        >
          <span>{salvo === "criado" ? "Item cadastrado." : "Alterações salvas."}</span>
          {salvo === "criado" && (
            <Link href="/itens/novo" className="font-medium underline">
              Cadastrar outro item
            </Link>
          )}
        </div>
      )}

      <header className="mb-4 flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-500">Patrimônio</p>
          <h1 className="text-2xl font-semibold break-all text-slate-900">{item.numPatrimonio}</h1>
          <p className="mt-1 text-slate-700">{item.descricao}</p>
        </div>
        <Link href={`/itens/${item.id}/editar`} className={classesBotao("secundario", true)}>
          Editar
        </Link>
      </header>

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-4">
          {item.fotos.length > 0 && (
            <Cartao className="p-2 sm:p-2">
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {item.fotos.map((f) => (
                  <li key={f.chave}>
                    <a href={`/${f.chave}`} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden rounded-lg bg-slate-100">
                      {/* eslint-disable-next-line @next/next/no-img-element -- foto protegida por login */}
                      <img src={`/${f.chaveMiniatura}`} alt="Foto do item" className="size-full object-cover" loading="lazy" />
                    </a>
                  </li>
                ))}
              </ul>
            </Cartao>
          )}

          <Cartao>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div className="col-span-2">
                <dt className="text-slate-500">Estado</dt>
                <dd className="mt-0.5">
                  <Selo cor={estado.cor}>{estado.rotulo}</Selo>
                </dd>
              </div>
              {dados.map(([rotulo, valor]) => (
                <div key={rotulo}>
                  <dt className="text-slate-500">{rotulo}</dt>
                  <dd className="mt-0.5 break-words text-slate-900">{valor || "—"}</dd>
                </div>
              ))}
              <div className="col-span-2">
                <dt className="text-slate-500">Observação</dt>
                <dd className="mt-0.5 whitespace-pre-wrap text-slate-900">{item.observacao || "—"}</dd>
              </div>
            </dl>
          </Cartao>
        </div>

        <Cartao>
          <h2 className="mb-3 font-medium text-slate-900">Histórico</h2>
          <ol className="space-y-3 text-sm">
            {item.historico.map((h) => (
              <li key={h.id} className="border-l-2 border-slate-200 pl-3">
                {descreverEvento(h.acao, h.detalhes as Detalhes).map((linha, i) => (
                  <p key={i} className="break-words text-slate-800">
                    {linha}
                  </p>
                ))}
                <p className="text-xs text-slate-500">
                  {h.usuario} · {formatarData(h.criadoEm)}
                </p>
              </li>
            ))}
          </ol>
        </Cartao>
      </div>
    </>
  );
}
