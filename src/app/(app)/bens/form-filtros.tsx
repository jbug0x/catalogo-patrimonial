"use client";

import type { ReactNode } from "react";

/** Formulário GET que reaplica os filtros assim que um menu muda. */
export function FormFiltros({ acao = "/bens", children }: { acao?: string; children: ReactNode }) {
  return (
    <form
      action={acao}
      role="search"
      onChange={(e) => {
        if (e.target instanceof HTMLSelectElement) e.currentTarget.requestSubmit();
      }}
    >
      {children}
    </form>
  );
}
