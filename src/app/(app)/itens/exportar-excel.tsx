import { classesBotao, cx } from "@/components/ui";
import type { ParametrosFiltro } from "@/lib/filtros-itens";

/** Exporta para Excel os itens com os mesmos filtros da listagem. */
export function ExportarExcel({ parametros, total }: { parametros: ParametrosFiltro; total: number }) {
  return (
    <details className="group relative">
      <summary className={cx(classesBotao("secundario"), "cursor-pointer list-none select-none")}>
        Excel
      </summary>
      <form
        action="/relatorios/itens"
        method="get"
        className="absolute right-0 z-20 mt-2 w-72 space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-lg"
      >
        {parametros.q && <input type="hidden" name="q" value={parametros.q} />}
        {parametros.local && <input type="hidden" name="local" value={parametros.local} />}
        {parametros.estado && <input type="hidden" name="estado" value={parametros.estado} />}

        <p className="text-sm text-slate-700">
          Exportar <strong>{total}</strong> {total === 1 ? "item" : "itens"}
          {parametros.q || parametros.local || parametros.estado ? " (com os filtros atuais)" : ""}.
        </p>

        <fieldset className="space-y-2 text-sm">
          <legend className="mb-1 font-medium text-slate-900">Fotos na planilha</legend>
          <label className="flex items-start gap-2">
            <input type="radio" name="fotos" value="link" defaultChecked className="mt-0.5" />
            <span>
              Só o link <span className="block text-xs text-slate-500">Arquivo leve. A foto abre no navegador.</span>
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input type="radio" name="fotos" value="miniatura" className="mt-0.5" />
            <span>
              Miniatura na célula
              <span className="block text-xs text-slate-500">Mais pesado e demora mais com muitos itens.</span>
            </span>
          </label>
        </fieldset>

        <button type="submit" className={cx(classesBotao("primario"), "w-full")} disabled={total === 0}>
          Baixar planilha
        </button>
      </form>
    </details>
  );
}
