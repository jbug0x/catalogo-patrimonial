"use client";

import { startTransition, useActionState, useState } from "react";
import { ListaPendencias } from "@/components/lista-pendencias";
import { Cartao, classesBotao, cx } from "@/components/ui";
import { analisarPlanilha, confirmarImportacao, type Previa } from "./actions";

export function ImportarPlanilha() {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, analisar, analisando] = useActionState(analisarPlanilha, {});
  const [resultado, confirmar, gravando] = useActionState(confirmarImportacao, {} as Previa);
  const [mostrarErroGravacao, setMostrarErroGravacao] = useState(false);

  function escolher(f: File | null) {
    setArquivo(f);
    setMostrarErroGravacao(false);
    if (!f) return;
    const dados = new FormData();
    dados.set("arquivo", f);
    startTransition(() => analisar(dados));
  }

  function gravar() {
    if (!arquivo || !previa.hash) return;
    const dados = new FormData();
    dados.set("arquivo", arquivo);
    dados.set("hash", previa.hash);
    setMostrarErroGravacao(true);
    startTransition(() => confirmar(dados));
  }

  const temPrevia = arquivo && previa.hash && !analisando;
  const totalBens = previa.abas?.reduce((s, a) => s + a.bens, 0) ?? 0;

  return (
    <div className="space-y-4">
      <Cartao>
        <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="arquivo">
          Planilha (.xlsx)
        </label>
        <input
          id="arquivo"
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          disabled={analisando || gravando}
          onChange={(e) => escolher(e.target.files?.[0] ?? null)}
          className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:font-medium file:text-blue-800"
        />
        <p className="mt-2 text-xs text-slate-500">
          Abas lidas: Inventário, Computadores, Telas Secundárias e Sebrae. Nada é gravado antes de você confirmar.
        </p>
        {analisando && <p className="mt-3 text-sm text-slate-600">Lendo a planilha…</p>}
        {previa.erro && !analisando && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {previa.erro}
          </p>
        )}
      </Cartao>

      {temPrevia && (
        <>
          <Cartao className="space-y-3">
            <h2 className="font-medium text-slate-900">Prévia: {previa.nomeArquivo}</h2>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-slate-100">
                {previa.abas!.map((a) => (
                  <tr key={a.aba}>
                    <td className="py-1.5 text-slate-700">{a.aba}</td>
                    <td className="py-1.5 text-right font-medium tabular-nums">{a.bens} bens</td>
                  </tr>
                ))}
                <tr>
                  <td className="py-1.5 font-medium">Total</td>
                  <td className="py-1.5 text-right font-semibold tabular-nums">{totalBens} bens</td>
                </tr>
              </tbody>
            </table>
            {previa.abasIgnoradas!.length > 0 && (
              <p className="text-xs text-slate-500">Abas ignoradas: {previa.abasIgnoradas!.join(", ")}.</p>
            )}
            <dl className="grid gap-2 text-sm sm:grid-cols-3">
              {(
                [
                  ["Setores", previa.setores!],
                  ["Locais", previa.locais!],
                  ["Categorias", previa.categorias!],
                ] as const
              ).map(([rotulo, lista]) => (
                <div key={rotulo}>
                  <dt className="font-medium text-slate-700">
                    {rotulo} ({lista.length})
                  </dt>
                  <dd className="text-xs text-slate-500">{lista.join(", ") || "—"}</dd>
                </div>
              ))}
            </dl>
            <p className="text-xs text-slate-500">Os que já existirem no sistema são reaproveitados.</p>
          </Cartao>

          {previa.observacoes!.length > 0 && (
            <Cartao>
              <h2 className="mb-2 font-medium text-slate-900">O que não dá para gravar literalmente ({previa.observacoes!.length})</h2>
              <ul className="space-y-1 text-sm text-slate-700">
                {previa.observacoes!.map((o) => (
                  <li key={`${o.aba}:${o.linha}`}>
                    <span className="text-slate-500">
                      {o.aba}, linha {o.linha}:
                    </span>{" "}
                    {o.textos.join(" ")}
                  </li>
                ))}
              </ul>
            </Cartao>
          )}

          <Cartao>
            <h2 className="mb-1 font-medium text-slate-900">Pendências para revisão manual ({previa.pendencias!.length})</h2>
            <p className="mb-3 text-xs text-slate-500">
              A importação não corrige nada: estes itens entram como estão e ficam listados para conferência.
            </p>
            <ListaPendencias pendencias={previa.pendencias!} />
          </Cartao>

          <Cartao className="space-y-3">
            {previa.jaImportadoEm ? (
              <p role="alert" className="text-sm text-red-700">
                Este arquivo já foi importado em {new Date(previa.jaImportadoEm).toLocaleString("pt-BR")}.
              </p>
            ) : (
              <>
                {previa.bensNoBanco! > 0 && (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    Já existem {previa.bensNoBanco} bens no sistema. Os {totalBens} desta planilha serão <b>adicionados</b> a
                    eles (não substituem nem atualizam os atuais).
                  </p>
                )}
                <button
                  type="button"
                  onClick={gravar}
                  disabled={gravando}
                  className={cx(classesBotao("primario"), "w-full sm:w-auto")}
                >
                  {gravando ? "Importando…" : `Confirmar e importar ${totalBens} bens`}
                </button>
                {mostrarErroGravacao && resultado.erro && !gravando && (
                  <p role="alert" className="text-sm text-red-700">
                    {resultado.erro}
                  </p>
                )}
              </>
            )}
          </Cartao>
        </>
      )}
    </div>
  );
}
