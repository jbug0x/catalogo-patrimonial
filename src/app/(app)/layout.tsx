import Link from "next/link";
import { NavRodape, NavTopo, type ItemNav } from "@/components/navegacao";
import { classesBotao } from "@/components/ui";
import { exigirUsuario } from "@/lib/auth";
import { sair } from "../login/actions";

const ICONES = {
  inicio: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  itens: "M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8",
  locais: "M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  usuarios:
    "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.15a3.5 3.5 0 0 1 0 6.7",
  conta: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
};

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  const usuario = await exigirUsuario();

  const itens: ItemNav[] = [
    { href: "/", rotulo: "Início", icone: ICONES.inicio },
    { href: "/itens", rotulo: "Itens", icone: ICONES.itens },
    ...(usuario.perfil === "admin"
      ? [
          { href: "/admin/locais", rotulo: "Locais", icone: ICONES.locais },
          { href: "/admin/usuarios", rotulo: "Usuários", icone: ICONES.usuarios },
        ]
      : []),
    { href: "/conta", rotulo: "Conta", icone: ICONES.conta },
  ];

  return (
    <div className="min-h-dvh pb-20 sm:pb-0">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold text-slate-900">
            <span className="flex size-8 items-center justify-center rounded-lg bg-blue-700 text-xs font-bold text-white">
              CP
            </span>
            <span className="hidden sm:inline">Catálogo Patrimonial</span>
          </Link>
          <NavTopo itens={itens} />
          <div className="ml-auto flex items-center gap-3">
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
