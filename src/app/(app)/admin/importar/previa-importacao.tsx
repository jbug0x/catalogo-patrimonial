import { ListaPendencias } from "@/components/lista-pendencias";
import { Cartao } from "@/components/ui";
import type { Previa } from "./actions";

const LINHAS_CITADAS = 8;

function citar(lista: string[]) {
  const resto = lista.length - LINHAS_CITADAS;
  return lista.slice(0, LINHAS_CITADAS).join(", ") + (resto > 0 ? ` e mais ${resto}` : "");
}

const contar = (n: number) => `${n} ${n === 1 ? "bem" : "bens"}`;

/** Como os bens vão ficar com o mapeamento escolhido. */
export function PreviaImportacao({ previa }: { previa: Previa }) {
  const nomes = [
    ["Setores", previa.setores],
    ["Locais", previa.locais],
    ["Categorias", previa.categorias],
  ] as const;
  return (
    <>
      <Cartao className="space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Como vai ficar</h2>
        <table className="w-full text-sm">
          <tbody className="divide-y divide-slate-200">
            {previa.abas.map((a) => (
              <tr key={a.aba}>
                <td className="py-1.5 text-slate-700">{a.aba}</td>
                <td className="py-1.5 text-right font-medium tabular-nums">{contar(a.bens)}</td>
              </tr>
            ))}
            <tr>
              <td className="py-1.5 font-medium">Total</td>
              <td className="py-1.5 text-right font-medium text-slate-900 tabular-nums">{contar(previa.total)}</td>
            </tr>
          </tbody>
        </table>

        {previa.jaExistentes.length > 0 && (
          <details className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
            <summary className="cursor-pointer">
              {previa.jaExistentes.length} {previa.jaExistentes.length === 1 ? "linha fica" : "linhas ficam"} de fora: o bem já
              está no sistema
            </summary>
            <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto text-xs">
              {previa.jaExistentes.map((e) => (
                <li key={`${e.aba}:${e.linha}`}>
                  {e.aba}, linha {e.linha}: {e.rotulo}, {e.numero}
                </li>
              ))}
            </ul>
          </details>
        )}

        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          {nomes.map(([rotulo, lista]) => (
            <div key={rotulo}>
              <dt className="font-medium text-slate-700">
                {rotulo} ({lista.length})
              </dt>
              <dd className="text-xs text-slate-600">{lista.join(", ") || "—"}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-slate-600">
          Os que já existirem no sistema são reaproveitados; os outros são criados.
          {previa.semCategoria > 0 && ` Sem categoria: ${contar(previa.semCategoria)}.`}
        </p>
      </Cartao>

      {previa.amostra.length > 0 && (
        <Cartao>
          <h2 className="mb-2 text-sm font-semibold text-slate-900">Primeiros bens de cada tabela</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-600">
                <tr>
                  {["Linha", "Patrimônio", "Descrição", "Categoria", "Setor", "Local", "Nº de série", "Nome na rede"].map((t) => (
                    <th key={t} className="py-1.5 pr-4 font-medium whitespace-nowrap">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {previa.amostra.map((b) => (
                  <tr key={b.ref} className="whitespace-nowrap">
                    <td className="py-1.5 pr-4 text-slate-600">
                      {b.aba}, {b.linha}
                    </td>
                    {[b.numeros, b.descricao, b.categoria, b.setor, b.local, b.numSerie, b.nomeRede].map((v, i) => (
                      <td key={i} className="py-1.5 pr-4 text-slate-900">
                        {v || <span className="text-slate-400">—</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Cartao>
      )}

      {previa.observacoes.length > 0 && (
        <Cartao>
          <h2 className="mb-2 text-sm font-semibold text-slate-900">Avisos da leitura</h2>
          <ul className="space-y-2 text-sm text-slate-700">
            {previa.observacoes.map((o) => (
              <li key={o.texto}>
                {o.texto}
                <span className="block text-xs text-slate-600">
                  {o.linhas.length === 1 ? "Linha" : `${o.linhas.length} linhas`}: {citar(o.linhas)}
                </span>
              </li>
            ))}
          </ul>
        </Cartao>
      )}

      <Cartao>
        <h2 className="mb-1 text-sm font-semibold text-slate-900">Pendências para revisão manual ({previa.pendencias.length})</h2>
        <p className="mb-3 text-xs text-slate-600">
          A importação não corrige nada: estes itens entram como estão e ficam listados para conferência.
        </p>
        <ListaPendencias pendencias={previa.pendencias} />
      </Cartao>
    </>
  );
}
