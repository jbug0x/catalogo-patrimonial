import { count, eq } from "drizzle-orm";
import Link from "next/link";
import { Cartao, classesBotao, cx, Titulo } from "@/components/ui";
import { db } from "@/db";
import { itens, salas, setores } from "@/db/schema";
import { exigirUsuario } from "@/lib/auth";

export default async function PaginaInicio() {
  const usuario = await exigirUsuario();

  const [[totalItens], [totalSetores], [totalSalas]] = await Promise.all([
    db.select({ n: count() }).from(itens),
    db.select({ n: count() }).from(setores).where(eq(setores.ativo, true)),
    db.select({ n: count() }).from(salas).where(eq(salas.ativo, true)),
  ]);

  const numeros = [
    { rotulo: "Itens patrimoniados", valor: totalItens.n, href: "/itens" },
    { rotulo: "Setores ativos", valor: totalSetores.n, href: usuario.perfil === "admin" ? "/admin/locais" : null },
    { rotulo: "Salas ativas", valor: totalSalas.n, href: usuario.perfil === "admin" ? "/admin/locais" : null },
  ];

  return (
    <>
      <Titulo descricao="Resumo do inventário.">Olá, {usuario.nome.split(" ")[0]}</Titulo>

      <Link href="/itens/novo" className={cx(classesBotao("primario"), "mb-4 w-full py-4 text-lg sm:w-auto")}>
        + Cadastrar item
      </Link>

      <div className="grid grid-cols-3 gap-3">
        {numeros.map((n) => {
          const conteudo = (
            <>
              <p className="text-2xl font-semibold tabular-nums text-slate-900 sm:text-3xl">{n.valor}</p>
              <p className="mt-1 text-xs text-slate-600 sm:text-sm">{n.rotulo}</p>
            </>
          );
          return (
            <Cartao key={n.rotulo} className="p-0 sm:p-0">
              {n.href ? (
                <Link href={n.href} className="block rounded-xl p-3 hover:bg-slate-50 sm:p-4">
                  {conteudo}
                </Link>
              ) : (
                <div className="p-3 sm:p-4">{conteudo}</div>
              )}
            </Cartao>
          );
        })}
      </div>

      {usuario.perfil === "admin" && totalSalas.n === 0 && (
        <Cartao className="mt-4 border-amber-200 bg-amber-50">
          <p className="text-sm text-amber-900">
            Antes de cadastrar itens,{" "}
            <Link href="/admin/locais" className="font-medium underline">
              cadastre os setores e salas
            </Link>
            .
          </p>
        </Cartao>
      )}
    </>
  );
}
