import type { ReactNode } from "react";
import { trocarTema } from "@/app/tema/actions";
import type { Aparencia } from "@/lib/aparencia";
import type { Tema } from "@/lib/tema";

type Textos = Pick<
  Aparencia,
  "nomeSistema" | "unidade" | "instituicao" | "instituicaoDescricao" | "orgaoSuperior" | "orgaoSuperiorDescricao"
>;

/** Topo de uma linha, preso ao rolar. No tablet o menu desce para uma segunda linha. */
export function Cabecalho({ children }: { children: ReactNode }) {
  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50">
      <div className="mx-auto flex min-h-14 max-w-[85rem] flex-wrap items-center gap-x-5 px-4 sm:px-7">{children}</div>
    </header>
  );
}

/** Logo e nome da instituição, com o do sistema ao lado. Sem instituição, só o do sistema. */
export function Marca({ textos, logo }: { textos: Textos; logo: string | null }) {
  const sistema = [textos.nomeSistema, textos.unidade].filter(Boolean).join(" ");
  const principal = textos.instituicao || (logo ? "" : sistema);
  return (
    <span className="flex min-w-0 items-center gap-3">
      {logo && (
        // Fundo branco fixo: a logo costuma ser feita para papel, e some no tema escuro.
        // eslint-disable-next-line @next/next/no-img-element -- já vem pequena e muda sem novo build
        <img src={logo} alt={textos.instituicao || textos.instituicaoDescricao || "Logo"} className="h-9 w-auto max-w-32 shrink-0 rounded bg-white object-contain p-1" />
      )}
      {principal && <span className="truncate font-semibold tracking-tight text-slate-900">{principal}</span>}
      {principal !== sistema && (
        <span className="hidden truncate border-l border-slate-200 pl-3 text-xs text-slate-600 xl:block">{sistema}</span>
      )}
    </span>
  );
}

export function BotaoTema({ tema }: { tema: Tema }) {
  const rotulo = tema === "escuro" ? "Usar o tema claro" : "Usar o tema escuro";
  return (
    <form action={trocarTema} className="flex">
      <button type="submit" title={rotulo} aria-label={rotulo} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900">
        <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path
            d={
              tema === "escuro"
                ? "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.700 17.700l1.400 1.400M2 12h2M20 12h2M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400"
                : "M20 14.500A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500z"
            }
          />
        </svg>
      </button>
    </form>
  );
}

export function Rodape({ textos, codigoFonte }: { textos?: Textos; codigoFonte: string }) {
  const nome = textos && [textos.instituicaoDescricao || textos.instituicao || textos.nomeSistema, textos.orgaoSuperior].filter(Boolean).join(" · ");
  return (
    <footer className="border-t border-slate-200 text-xs text-slate-600">
      <div className="mx-auto flex max-w-[85rem] flex-wrap justify-between gap-x-6 gap-y-1 px-4 py-3 sm:px-7">
        <span>{nome}</span>
        <span>
          Software livre (AGPL-3.0) ·{" "}
          <a href={codigoFonte} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-slate-900">
            Código-fonte
          </a>
        </span>
      </div>
    </footer>
  );
}
