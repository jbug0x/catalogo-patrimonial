import Link from "next/link";
import { TIPOS_PENDENCIA, type Pendencia, type TipoPendencia } from "@/lib/pendencias";

/**
 * Pendências agrupadas por tipo, cada grupo recolhível.
 * `linkDoBem` devolve o endereço da ficha (só existe depois de gravado).
 */
export function ListaPendencias({
  pendencias,
  linkDoBem,
  limitePorTipo = 200,
}: {
  pendencias: Pendencia[];
  linkDoBem?: (id: string) => string | null;
  limitePorTipo?: number;
}) {
  if (!pendencias.length) return <p className="text-sm text-emerald-700">Nenhuma pendência encontrada.</p>;
  const tipos = (Object.keys(TIPOS_PENDENCIA) as TipoPendencia[]).filter((t) => pendencias.some((p) => p.tipo === t));
  return (
    <div className="border-b border-slate-200">
      {tipos.map((tipo) => {
        const doTipo = pendencias.filter((p) => p.tipo === tipo);
        return (
          <details key={tipo} className="group border-t border-slate-200 py-2.5">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm select-none">
              <span className="text-slate-400 transition-transform group-open:rotate-90">›</span>
              <span className="font-medium text-slate-900">{TIPOS_PENDENCIA[tipo]}</span>
              <span className="ml-auto font-medium text-slate-900 tabular-nums">{doTipo.length}</span>
            </summary>
            <ul className="mt-2 space-y-1.5 pb-1 pl-5 text-sm">
              {doTipo.slice(0, limitePorTipo).map((p) => {
                const href = linkDoBem?.(p.bemIds[0]);
                return (
                  <li key={p.chave} className="text-slate-700">
                    {href ? (
                      <Link href={href} className="hover:underline">
                        {p.descricao}
                      </Link>
                    ) : (
                      p.descricao
                    )}
                    {p.sugestao && <span className="block text-xs text-slate-600">{p.sugestao}</span>}
                  </li>
                );
              })}
              {doTipo.length > limitePorTipo && (
                <li className="text-xs text-slate-600">… e mais {doTipo.length - limitePorTipo}.</li>
              )}
            </ul>
          </details>
        );
      })}
    </div>
  );
}
