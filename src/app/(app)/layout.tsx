import Link from "next/link";
import { NavRodape, NavTopo, type ItemNav } from "@/components/navegacao";
import { classesBotao } from "@/components/ui";
import { exigirUsuario } from "@/lib/auth";
import { sair } from "../login/actions";

const ICONES = {
  inicio: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  bens: "M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8",
  admin:
    "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  conta: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
};

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  const usuario = await exigirUsuario();

  const itens: ItemNav[] = [
    { href: "/", rotulo: "Início", icone: ICONES.inicio },
    { href: "/bens", rotulo: "Bens", icone: ICONES.bens },
    ...(usuario.perfil === "administrador" ? [{ href: "/admin", rotulo: "Admin", icone: ICONES.admin }] : []),
    { href: "/conta", rotulo: "Conta", icone: ICONES.conta },
  ];

  return (
    <div className="min-h-dvh pb-20 sm:pb-0">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold text-slate-900">
            <span className="flex size-8 items-center justify-center rounded-lg bg-blue-700 text-xs font-bold text-white">
              PG
            </span>
            <span className="hidden lg:inline">Patrimônio GTI/NUINF</span>
          </Link>
          <NavTopo itens={itens} />
          <form action="/bens" role="search" className="ml-auto hidden md:block">
            <input
              name="q"
              type="search"
              placeholder="Buscar bem…"
              aria-label="Busca global"
              className="w-56 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </form>
          <div className="ml-auto flex items-center gap-3 md:ml-0">
            <span className="max-w-[40vw] truncate text-sm text-slate-600">{usuario.nome}</span>
            <form action={sair}>
              <button type="submit" className={classesBotao("secundario", true)}>
                Sair
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-5 sm:py-8">{children}</main>

      <NavRodape itens={itens} />
    </div>
  );
}
