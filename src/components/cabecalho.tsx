import type { ReactNode } from "react";

/**
 * Cabeçalho no padrão do site do Procon-ES, igual ao do Hub: marca à esquerda, formas
 * diagonais com o nome do governo à direita e a faixa azul embaixo (`children`), que fica
 * presa no topo ao rolar.
 */
export function Cabecalho({ children }: { children?: ReactNode }) {
  return (
    <>
      <div className="relative flex h-16 items-center justify-between gap-4 overflow-hidden bg-white px-4 sm:h-24 sm:px-8">
        <div className="z-[1]">
          <p className="font-display text-2xl leading-tight font-black tracking-wide text-blue-700 sm:text-[2rem]">PROCON-ES</p>
          <p className="hidden text-sm font-semibold text-slate-600 md:block">Instituto Estadual de Proteção e Defesa do Consumidor</p>
        </div>
        <div aria-hidden className="absolute inset-y-0 right-0 w-[42%] sm:w-[46%]">
          <span className="absolute -inset-y-5 -right-52 left-10 -skew-x-[38deg] bg-blue-700" />
          <span className="absolute -inset-y-5 -right-52 left-[35%] -skew-x-[38deg] bg-blue-800" />
          <span className="absolute -inset-y-5 -right-52 left-[75%] -skew-x-[38deg] bg-blue-600" />
        </div>
        <div className="z-[1] hidden text-right text-white md:block">
          <p className="font-display text-lg leading-tight font-extrabold">
            GOVERNO DO ESTADO
            <br />
            DO ESPÍRITO SANTO
          </p>
          <p className="text-[0.8125rem]">Secretaria da Justiça</p>
        </div>
      </div>
      <div className="sticky top-0 z-10 flex h-14 items-center gap-4 bg-blue-800 px-4 text-white sm:px-8">{children}</div>
    </>
  );
}

/** Nome do sistema na faixa azul. */
export function NomeDoSistema() {
  return (
    <span className="font-display font-extrabold tracking-wide whitespace-nowrap uppercase sm:text-xl">
      <span className="hidden sm:inline">Controle de </span>Patrimônio
      <span className="ml-2 hidden text-sm font-semibold text-blue-200 xl:inline">GTI/NUINF</span>
    </span>
  );
}

export function Rodape() {
  return (
    <footer className="bg-petroleo-600 px-4 py-3 text-center text-sm text-white">
      Instituto Estadual de Proteção e Defesa do Consumidor · Procon-ES
    </footer>
  );
}
