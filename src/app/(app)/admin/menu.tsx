"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cx } from "@/components/ui";

const GRUPOS = [
  {
    titulo: "Cadastros",
    itens: [
      { href: "/admin/cadastros?tipo=locais", rotulo: "Locais" },
      { href: "/admin/cadastros?tipo=setores", rotulo: "Setores" },
      { href: "/admin/cadastros?tipo=categorias", rotulo: "Categorias" },
      { href: "/admin/cadastros?tipo=origens", rotulo: "Origens" },
    ],
  },
  {
    titulo: "Configuração",
    itens: [
      { href: "/admin/formatos", rotulo: "Formatos de número" },
      { href: "/admin/aparencia", rotulo: "Aparência" },
      { href: "/admin/modelos", rotulo: "Modelos de configuração" },
    ],
  },
  {
    titulo: "Acesso e dados",
    itens: [
      { href: "/admin/usuarios", rotulo: "Usuários" },
      { href: "/admin/importar", rotulo: "Importar planilha" },
    ],
  },
];

/** Menu lateral do Admin no computador. Nas telas menores, só o caminho de volta. */
export function MenuAdmin() {
  const pathname = usePathname();
  const tipo = useSearchParams().get("tipo") ?? "locais";
  const atual = (href: string) => (href.includes("?") ? pathname === "/admin/cadastros" && href.endsWith(`=${tipo}`) : pathname.startsWith(href));
  const item = (href: string, rotulo: string, ativo: boolean) => (
    <Link
      key={href}
      href={href}
      aria-current={ativo ? "page" : undefined}
      className={cx("block rounded-lg px-3 py-1.5 text-sm", ativo ? "bg-slate-100 font-medium text-slate-900" : "text-slate-600 hover:text-slate-900")}
    >
      {rotulo}
    </Link>
  );
  return (
    <>
      {/* As telas de dentro (um usuário, um modelo) já têm o próprio "voltar". */}
      {pathname.split("/").length === 3 && (
        <Link href="/admin" className="mb-3 inline-block text-sm text-blue-700 lg:hidden">
          ‹ Administração
        </Link>
      )}
      <nav aria-label="Administração" className="sticky top-20 hidden w-52 shrink-0 self-start lg:block">
        {item("/admin", "Visão geral", pathname === "/admin")}
        {GRUPOS.map((g) => (
          <div key={g.titulo} className="mt-4">
            <p className="px-3 pb-1 text-xs text-slate-500">{g.titulo}</p>
            {g.itens.map((i) => item(i.href, i.rotulo, atual(i.href)))}
          </div>
        ))}
      </nav>
    </>
  );
}
