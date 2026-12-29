import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ListaPendencias } from "@/components/lista-pendencias";
import { Cartao, Titulo } from "@/components/ui";
import { db } from "@/db";
import { bens, importacaoLinhas, importacoes, usuarios } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth";
import { formatarData } from "@/lib/bens";
import { pendenciasDoBanco } from "@/lib/pendencias-bd";

export const metadata: Metadata = { title: "Relatório da importação" };

type Resumo = { abas: { aba: string; bens: number }[]; abasIgnoradas: string[]; bens: number; setores: number; locais: number; categorias: number; jaExistentes?: number };

export default async function PaginaRelatorioImportacao({ params }: PageProps<"/admin/importar/[id]">) {
  await exigirAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [imp] = await db
    .select({ nomeArquivo: importacoes.nomeArquivo, resumo: importacoes.resumo, criadoEm: importacoes.criadoEm, usuario: usuarios.nome })
    .from(importacoes)
    .leftJoin(usuarios, eq(usuarios.id, importacoes.usuarioId))
    .where(eq(importacoes.id, id));
  if (!imp) notFound();
  const resumo = imp.resumo as Resumo;

  const [linhas, idsDaImportacao, todas] = await Promise.all([
    db
      .select({ aba: importacaoLinhas.aba, linha: importacaoLinhas.linha, observacoes: importacaoLinhas.observacoes, bemId: importacaoLinhas.bemId })
      .from(importacaoLinhas)
      .where(eq(importacaoLinhas.importacaoId, id)),
    db.select({ id: bens.id }).from(bens).where(eq(bens.importacaoId, id)),
    pendenciasDoBanco(db),
  ]);
  const daImportacao = new Set(idsDaImportacao.map((b) => b.id));
  // Pendências atuais que envolvem bens desta importação (somem quando corrigidas).
  const pendencias = todas.filter((p) => p.bemIds.some((b) => daImportacao.has(b)));
  const anotadas = linhas.filter((l) => l.observacoes.length).sort((a, b) => a.aba.localeCompare(b.aba) || a.linha - b.linha);

  return (
    <>
      <Link href="/admin/importar" className="mb-3 inline-block text-sm text-blue-700">
        ‹ Importar planilha
      </Link>
      <Titulo descricao={`${imp.usuario ?? "Linha de comando"} · ${formatarData(imp.criadoEm)}`}>{imp.nomeArquivo}</Titulo>

      <div className="grid gap-2 lg:grid-cols-2 lg:has-[details[open]]:items-start">
        <Cartao className="flex flex-col">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">O que entrou</h2>
          <table className="w-full flex-1 border-y border-slate-200 text-sm">
            <tbody className="divide-y divide-slate-200">
              {resumo.abas.map((a) => (
                <tr key={a.aba}>
                  <td className="py-1.5 text-slate-700">{a.aba}</td>
                  <td className="py-1.5 text-right tabular-nums">{a.bens} bens</td>
                </tr>
              ))}
              <tr>
                <td className="py-1.5 font-medium">Total importado</td>
                <td className="py-1.5 text-right font-semibold tabular-nums">{resumo.bens} bens</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-3 text-xs text-slate-600">
            {resumo.setores} setores, {resumo.locais} locais e {resumo.categorias} categorias na planilha.
            {!!resumo.jaExistentes && ` ${resumo.jaExistentes} linhas ficaram de fora porque o bem já estava no sistema.`}
            {resumo.abasIgnoradas.length > 0 && ` Abas ignoradas: ${resumo.abasIgnoradas.join(", ")}.`}
          </p>
        </Cartao>

        <Cartao>
          <h2 className="mb-1 text-sm font-semibold text-slate-900">Pendências atuais destes bens ({pendencias.length})</h2>
          <p className="mb-3 text-xs text-slate-600">Recalculadas agora: o que já foi corrigido não aparece mais.</p>
          <ListaPendencias pendencias={pendencias} linkDoBem={(bemId) => `/bens/${bemId}`} />
        </Cartao>
      </div>

      {anotadas.length > 0 && (
        <Cartao className="mt-2">
          <h2 className="mb-2 text-sm font-semibold text-slate-900">Observações da importação ({anotadas.length})</h2>
          <ul className="text-sm">
            {anotadas.map((l) => (
              <li key={`${l.aba}:${l.linha}`} className="border-t border-slate-200 py-1.5">
                {l.bemId ? (
                  <Link href={`/bens/${l.bemId}`} className="text-slate-600 hover:underline">
                    {l.aba}, linha {l.linha}:
                  </Link>
                ) : (
                  <span className="text-slate-600">
                    {l.aba}, linha {l.linha}:
                  </span>
                )}{" "}
                <span className="text-slate-700">{l.observacoes.join(" ")}</span>
              </li>
            ))}
          </ul>
        </Cartao>
      )}
    </>
  );
}
