import { count, eq } from "drizzle-orm";
import Link from "next/link";
import { Cartao, Titulo } from "@/components/ui";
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
    { rotulo: "Itens patrimoniados", valor: totalItens.n },
    { rotulo: "Setores ativos", valor: totalSetores.n },
    { rotulo: "Salas ativas", valor: totalSalas.n },
  ];

  return (
    <>
      <Titulo descricao="Resumo do inventário.">Olá, {usuario.nome.split(" ")[0]}</Titulo>

      <div className="grid grid-cols-3 gap-3">
        {numeros.map((n) => (
          <Cartao key={n.rotulo} className="p-3 sm:p-4">
            <p className="text-2xl font-semibold tabular-nums text-slate-900 sm:text-3xl">{n.valor}</p>
            <p className="mt-1 text-xs text-slate-600 sm:text-sm">{n.rotulo}</p>
          </Cartao>
        ))}
      </div>

      <Cartao className="mt-4">
        <h2 className="font-medium text-slate-900">Cadastro de itens</h2>
        <p className="mt-1 text-sm text-slate-600">
          O cadastro de itens com fotos chega na próxima etapa.
          {usuario.perfil === "admin" && (
            <>
              {" "}
              Enquanto isso, já dá para{" "}
              <Link href="/admin/locais" className="font-medium text-blue-700 underline">
                cadastrar setores e salas
              </Link>{" "}
              e{" "}
              <Link href="/admin/usuarios" className="font-medium text-blue-700 underline">
                criar os usuários
              </Link>
              .
            </>
          )}
        </p>
      </Cartao>
    </>
  );
}
