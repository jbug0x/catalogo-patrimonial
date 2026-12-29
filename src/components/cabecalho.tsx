import type { ReactNode } from "react";
import type { Aparencia } from "@/lib/aparencia";

type Textos = Pick<
  Aparencia,
  "nomeSistema" | "unidade" | "instituicao" | "instituicaoDescricao" | "orgaoSuperior" | "orgaoSuperiorDescricao"
>;

/**
 * Marca da instituição à esquerda, formas diagonais com o órgão superior à direita e a faixa
 * embaixo (`children`), que fica presa no topo ao rolar. Sem instituição, órgão nem logo, só a
 * faixa. Os textos, a logo e as cores vêm de Admin > Aparência.
 */
export function Cabecalho({ textos, logo, children }: { textos: Textos; logo: string | null; children?: ReactNode }) {
  const temMarca = Boolean(logo || textos.instituicao || textos.instituicaoDescricao || textos.orgaoSuperior);
  return (
    <>
      {temMarca && (
        <div className="relative flex min-h-16 items-center justify-between gap-4 overflow-hidden bg-white px-4 py-2 sm:min-h-24 sm:px-8">
          <div className="z-[1] flex min-w-0 max-w-[62%] items-center gap-3 md:max-w-[52%]">
            {logo && (
              // eslint-disable-next-line @next/next/no-img-element -- já vem pequena e muda sem novo build
              <img src={logo} alt={textos.instituicao || textos.instituicaoDescricao || "Logo"} className="max-h-10 w-auto max-w-32 shrink-0 object-contain sm:max-h-16 sm:max-w-52" />
            )}
            <div className="min-w-0">
              {textos.instituicao && (
                <p className="line-clamp-2 font-display text-xl leading-tight font-black tracking-wide text-blue-700 sm:text-[1.75rem] lg:text-[2rem]">
                  {textos.instituicao}
                </p>
              )}
              {textos.instituicaoDescricao && (
                <p className="hidden text-sm leading-snug font-semibold text-slate-600 md:line-clamp-2">{textos.instituicaoDescricao}</p>
              )}
            </div>
          </div>
          <div aria-hidden className="absolute inset-y-0 right-0 w-[30%] sm:w-[42%]">
            <span className="absolute -inset-y-5 -right-52 left-10 -skew-x-[38deg] bg-blue-700" />
            <span className="absolute -inset-y-5 -right-52 left-[35%] -skew-x-[38deg] bg-blue-800" />
            <span className="absolute -inset-y-5 -right-52 left-[75%] -skew-x-[38deg] bg-blue-600" />
          </div>
          {textos.orgaoSuperior && (
            <div className="z-[1] hidden max-w-[30%] text-right text-white md:block">
              <p className="font-display text-lg leading-tight font-extrabold text-balance">{textos.orgaoSuperior}</p>
              {textos.orgaoSuperiorDescricao && <p className="truncate text-[0.8125rem]">{textos.orgaoSuperiorDescricao}</p>}
            </div>
          )}
        </div>
      )}
      <div className="sticky top-0 z-10 flex h-14 items-center gap-4 bg-blue-800 px-4 text-white sm:px-8">{children}</div>
    </>
  );
}

/** Nome do sistema na faixa do cabeçalho. */
export function NomeDoSistema({ textos }: { textos: Pick<Textos, "nomeSistema" | "unidade"> }) {
  return (
    <span className="block truncate font-display font-extrabold tracking-wide uppercase sm:text-xl">
      {textos.nomeSistema}
      {textos.unidade && <span className="ml-2 hidden text-sm font-semibold text-blue-200 xl:inline">{textos.unidade}</span>}
    </span>
  );
}

export function Rodape({ textos, codigoFonte }: { textos: Textos; codigoFonte: string }) {
  const nome = [textos.instituicaoDescricao, textos.instituicao].filter(Boolean).join(" · ") || textos.nomeSistema;
  return (
    <footer className="bg-rodape px-4 py-3 text-center text-sm text-white">
      {nome}
      <span className="mt-0.5 block text-xs">
        Software livre (AGPL-3.0) ·{" "}
        <a href={codigoFonte} target="_blank" rel="noreferrer" className="underline underline-offset-2">
          Código-fonte
        </a>
      </span>
    </footer>
  );
}
