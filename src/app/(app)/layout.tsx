import Link from "next/link";
import { BotaoTema, Cabecalho, Marca, Rodape } from "@/components/cabecalho";
import { NavPrincipal, NavRodape, type ItemNav } from "@/components/navegacao";
import { enderecoDaLogo, lerAparencia } from "@/lib/aparencia-bd";
import { exigirUsuario } from "@/lib/auth";
import { lerTema } from "@/lib/tema-cookie";
import { sair } from "../login/actions";

const ICONES = {
  inicio: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  bens: "M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8",
  pendencias: "M12 4 2.5 20h19zM12 10v4M12 17v.01",
  resumo: "M4 20h16M7 20v-7M12 20V5M17 20v-10",
  ajuda: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.3a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.1.9-1.1 1.9M12 16.5v.01",
  admin:
    "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
};

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  const usuario = await exigirUsuario();
  const [aparencia, tema] = await Promise.all([lerAparencia(), lerTema()]);

  const itens: ItemNav[] = [
    { href: "/", rotulo: "Início", icone: ICONES.inicio },
    { href: "/bens", rotulo: "Bens", icone: ICONES.bens },
    { href: "/pendencias", rotulo: "Pendências", icone: ICONES.pendencias },
    { href: "/resumo", rotulo: "Resumo", icone: ICONES.resumo },
    ...(usuario.perfil === "administrador" ? [{ href: "/admin", rotulo: "Admin", icone: ICONES.admin }] : []),
    { href: "/ajuda", rotulo: "Ajuda", icone: ICONES.ajuda },
  ];

  return (
    <div className="flex min-h-dvh flex-col pb-16 sm:pb-0">
      <Cabecalho>
        <Link href="/" className="min-w-0 shrink py-2">
          <Marca textos={aparencia} logo={aparencia.logo && enderecoDaLogo(aparencia.logo)} />
        </Link>
        <NavPrincipal itens={itens} />
        <form action="/bens" role="search" className="ml-auto hidden md:block">
          <input
            name="q"
            type="search"
            placeholder="Buscar bem"
            aria-label="Busca global"
            className="w-44 rounded-lg border border-slate-200 bg-superficie px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none xl:w-56"
          />
        </form>
        <div className="ml-auto flex min-w-0 items-center gap-1 text-sm md:ml-0">
          <BotaoTema tema={tema} />
          <Link href="/conta" title="Minha conta" className="max-w-36 truncate rounded-lg px-2 py-1.5 hover:bg-slate-100 hover:text-slate-900">
            {usuario.nome}
          </Link>
          <form action={sair}>
            <button type="submit" className="rounded-lg px-2 py-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900">
              Sair
            </button>
          </form>
        </div>
      </Cabecalho>

      <main className="mx-auto w-full max-w-[85rem] flex-1 px-4 py-5 sm:px-7 sm:py-7">{children}</main>

      <Rodape textos={aparencia} codigoFonte={aparencia.codigoFonte} />
      <NavRodape itens={itens} />
    </div>
  );
}
