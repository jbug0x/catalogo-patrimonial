import type { ReactNode } from "react";
import { cx } from "@/components/ui";

export type Dado = { rotulo: string; valor: ReactNode; /** Ocupa a linha toda. */ largo?: boolean };

/** Rótulo à esquerda, valor à direita. As linhas esticam para acompanhar a coluna ao lado. */
export function Dados({ dados, colunas = true }: { dados: Dado[]; colunas?: boolean }) {
  const curtos = dados.filter((d) => !d.largo).length;
  let vistos = 0;
  return (
    <dl className={cx("grid flex-1 auto-rows-[minmax(min-content,1fr)] gap-x-10 text-sm", colunas && "sm:grid-cols-2")}>
      {dados.map((d) => {
        // Sobrou um sozinho na última linha: ocupa as duas colunas.
        const largo = d.largo || (++vistos === curtos && curtos % 2 === 1);
        return (
          <div key={d.rotulo} className={cx("flex items-center justify-between gap-6 border-t border-slate-200 py-2.5", colunas && largo && "sm:col-span-2")}>
            <dt className="shrink-0 text-slate-600">{d.rotulo}</dt>
            <dd className="min-w-0 text-right break-words whitespace-pre-wrap text-slate-900">{d.valor || <span className="text-slate-600">Não informado</span>}</dd>
          </div>
        );
      })}
    </dl>
  );
}
