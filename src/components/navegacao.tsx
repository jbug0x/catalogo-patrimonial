"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { listaLembrada } from "./lembrar-lista";
import { cx } from "./ui";

export type ItemNav = { href: string; rotulo: string; icone: string };

function ativo(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

/**
 * Voltar a uma tela pelo menu reabre a lista com os filtros de antes. Clicar no item da
 * lista em que já se está abre do zero.
 */
function useReabrirLista() {
  const pathname = usePathname();
  const router = useRouter();
  return (e: { preventDefault: () => void }, href: string) => {
    if (pathname === href) return;
    const url = listaLembrada(href)?.url;
    if (!url || url === href) return;
    e.preventDefault();
    router.push(url);
  };
}

function Icone({ d, className }: { d: string; className: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}

/** Menu das telas maiores: na linha do topo no computador, na de baixo no tablet. */
export function NavPrincipal({ itens }: { itens: ItemNav[] }) {
  const pathname = usePathname();
  const reabrir = useReabrirLista();
  return (
    <nav aria-label="Navegação principal" className="order-last -mx-2 hidden w-full gap-0.5 pb-2 sm:flex lg:order-none lg:mx-0 lg:w-auto lg:pb-0">
      {itens.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          onNavigate={(e) => reabrir(e, item.href)}
          aria-current={ativo(pathname, item.href) ? "page" : undefined}
          className={cx(
            "rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap",
            ativo(pathname, item.href) ? "bg-slate-100 text-slate-900" : "text-slate-600 hover:text-slate-900",
          )}
        >
          {item.rotulo}
        </Link>
      ))}
    </nav>
  );
}

/** Barra fixa no rodapé (celular). */
export function NavRodape({ itens }: { itens: ItemNav[] }) {
  const pathname = usePathname();
  const reabrir = useReabrirLista();
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-superficie pb-[env(safe-area-inset-bottom)] sm:hidden"
      aria-label="Navegação principal"
    >
      <ul className="flex">
        {itens.map((item) => (
          <li key={item.href} className="flex-1">
            <Link
              href={item.href}
              onNavigate={(e) => reabrir(e, item.href)}
              className={cx(
                "flex flex-col items-center gap-0.5 py-2 text-xs font-semibold",
                ativo(pathname, item.href) ? "text-blue-700" : "text-slate-600",
              )}
            >
              <Icone d={item.icone} className="size-6" />
              {item.rotulo}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
