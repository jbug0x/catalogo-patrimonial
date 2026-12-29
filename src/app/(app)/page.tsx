import { count, eq, isNull } from "drizzle-orm";
import Link from "next/link";
import { Cartao, classesBotao, cx, Input, Titulo } from "@/components/ui";
import { db } from "@/db";
import { bens, categorias } from "@/db/schema";
import { tituloDoSistema } from "@/lib/aparencia";
import { lerAparencia } from "@/lib/aparencia-bd";
import { exigirUsuario } from "@/lib/auth";
import { rotuloStatus, STATUS } from "@/lib/bens";
import { painelDePendencias } from "@/lib/pendencias-bd";
import { podeEditar } from "@/lib/perfis";

export default async function PaginaInicio() {
  const usuario = await exigirUsuario();
  const aparencia = await lerAparencia();

  const [painel, [total], porStatus, porCategoria, [semLocal]] = await Promise.all([
    painelDePendencias(db),
    db.select({ n: count() }).from(bens),
    db.select({ status: bens.status, n: count() }).from(bens).groupBy(bens.status),
    db
      .select({ id: categorias.id, nome: categorias.nome, n: count(bens.id) })
      .from(categorias)
      .innerJoin(bens, eq(bens.categoriaId, categorias.id))
      .groupBy(categorias.id),
    db.select({ n: count() }).from(bens).where(isNull(bens.localId)),
  ]);
  porCategoria.sort((a, b) => b.n - a.n);

  return (
    <>
      <Titulo descricao={tituloDoSistema(aparencia)}>Olá, {usuario.nome.split(" ")[0]}</Titulo>

      <form action="/bens" role="search" className="mb-4 flex gap-2">
        <Input name="q" type="search" placeholder="Patrimônio, série, nome na rede…" aria-label="Buscar bem" autoComplete="off" />
        <button type="submit" className={classesBotao("secundario")}>
          Buscar
        </button>
      </form>

      {podeEditar(usuario.perfil) && (
        <Link href="/bens/novo" className={cx(classesBotao("primario"), "mb-4 w-full py-4 text-lg sm:w-auto")}>
          + Cadastrar bem
        </Link>
      )}

      {total.n === 0 ? (
        <Cartao>
          <p className="text-sm text-slate-700">Nenhum bem cadastrado ainda.</p>
          {usuario.perfil === "administrador" && (
            <Link href="/admin/importar" className="mt-2 inline-block text-sm font-medium text-blue-700 underline">
              Importar uma planilha
            </Link>
          )}
        </Cartao>
      ) : (
        <>
        {painel.pendencias.length > 0 && (
          <Link href="/pendencias" className="mb-4 block rounded-xl border border-amber-300 bg-amber-50 p-4 hover:border-amber-400">
            <p className="font-medium text-amber-950">
              {painel.pendencias.length.toLocaleString("pt-BR")} {painel.pendencias.length === 1 ? "pendência" : "pendências"} em{" "}
              {painel.porBem.size.toLocaleString("pt-BR")} {painel.porBem.size === 1 ? "bem" : "bens"}
            </p>
            <p className="text-sm text-amber-900">Ver o que falta preencher ou corrigir ›</p>
          </Link>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Cartao>
            <Link href="/bens" className="block">
              <p className="font-display text-4xl font-black text-slate-700">{total.n.toLocaleString("pt-BR")}</p>
              <p className="text-sm text-slate-600">bens cadastrados</p>
            </Link>
            <ul className="mt-3 space-y-1 text-sm">
              {STATUS.map((s) => {
                const n = porStatus.find((p) => p.status === s.valor)?.n ?? 0;
                if (!n) return null;
                return (
                  <li key={s.valor}>
                    <Link href={`/bens?status=${s.valor}`} className="flex justify-between hover:underline">
                      <span className="text-slate-700">{rotuloStatus(s.valor).rotulo}</span>
                      <span className="tabular-nums">{n}</span>
                    </Link>
                  </li>
                );
              })}
              {semLocal.n > 0 && (
                <li>
                  <Link href="/bens?local=sem" className="flex justify-between text-amber-800 hover:underline">
                    <span>Sem local</span>
                    <span className="tabular-nums">{semLocal.n}</span>
                  </Link>
                </li>
              )}
            </ul>
          </Cartao>
          <Cartao>
            <h2 className="mb-2 text-sm font-bold text-slate-700">Por categoria</h2>
            <ul className="space-y-1 text-sm">
              {porCategoria.map((c) => (
                <li key={c.id}>
                  <Link href={`/bens?categoria=${c.id}`} className="flex justify-between hover:underline">
                    <span className="text-slate-700">{c.nome}</span>
                    <span className="tabular-nums">{c.n}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Cartao>
        </div>
        </>
      )}
    </>
  );
}
