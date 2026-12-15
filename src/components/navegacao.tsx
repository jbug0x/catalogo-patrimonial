"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "./ui";

export type ItemNav = { href: string; rotulo: string; icone: string };

function ativo(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

/** Links no topo (telas largas). */
export function NavTopo({ itens }: { itens: ItemNav[] }) {
  const pathname = usePathname();
  return (
    <nav className="hidden items-center gap-1 sm:flex">
      {itens.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={cx(
            "rounded-lg px-3 py-1.5 text-sm font-medium",
            ativo(pathname, item.href)
              ? "bg-blue-50 text-blue-800"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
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
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden"
      aria-label="Navegação principal"
    >
      <ul className="flex">
        {itens.map((item) => (
          <li key={item.href} className="flex-1">
            <Link
              href={item.href}
              className={cx(
                "flex flex-col items-center gap-0.5 py-2 text-xs font-medium",
                ativo(pathname, item.href) ? "text-blue-700" : "text-slate-500",
              )}
            >
              <svg
                viewBox="0 0 24 24"
                className="size-6"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d={item.icone} />
              </svg>
              {item.rotulo}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
