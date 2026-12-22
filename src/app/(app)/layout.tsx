import Link from "next/link";
import { NavRodape, NavTopo, type ItemNav } from "@/components/navegacao";
import { classesBotao } from "@/components/ui";
import { exigirUsuario } from "@/lib/auth";
import { sair } from "../login/actions";

const ICONES = {
  inicio: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  bens: "M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8",
  pendencias: "M12 4 2.5 20h19zM12 10v4M12 17v.01",
  resumo: "M4 20h16M7 20v-7M12 20V5M17 20v-10",
  admin:
    "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
};

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  const usuario = await exigirUsuario();

  const itens: ItemNav[] = [
    { href: "/", rotulo: "Início", icone: ICONES.inicio },
    { href: "/bens", rotulo: "Bens", icone: ICONES.bens },
    { href: "/pendencias", rotulo: "Pendências", icone: ICONES.pendencias },
    { href: "/resumo", rotulo: "Resumo", icone: ICONES.resumo },
    ...(usuario.perfil === "administrador" ? [{ href: "/admin", rotulo: "Admin", icone: ICONES.admin }] : []),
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
            <Link href="/conta" title="Minha conta" className="max-w-[40vw] truncate py-2 text-sm text-slate-600 underline decoration-slate-300 underline-offset-4 hover:text-slate-900">
              {usuario.nome}
            </Link>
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
