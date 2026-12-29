import { asc } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Campo, Cartao, Input, Select, Selo, Titulo } from "@/components/ui";
import { db } from "@/db";
import { usuarios } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth";
import { PERFIS, rotuloPerfil } from "@/lib/perfis";
import { criarUsuario } from "./actions";

export const metadata: Metadata = { title: "Usuários" };

export default async function PaginaUsuarios() {
  const admin = await exigirAdmin();

  const lista = await db
    .select({
      id: usuarios.id,
      nome: usuarios.nome,
      login: usuarios.login,
      perfil: usuarios.perfil,
      ativo: usuarios.ativo,
    })
    .from(usuarios)
    .orderBy(asc(usuarios.nome));

  return (
    <>
      <Titulo descricao="Quem pode entrar no sistema. Só o admin cria contas.">Usuários</Titulo>

      <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-2">
          <Cartao className="p-0">
            <h2 className="px-4 pt-4 pb-3 text-sm font-semibold text-slate-900 sm:px-5 sm:pt-5">Contas</h2>
            <ul className="text-sm">
              {lista.map((u) => (
                <li key={u.id} className="border-t border-slate-200">
                  <Link
                    href={`/admin/usuarios/${u.id}`}
                    className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 sm:px-5"
                  >
                    <div className="min-w-0 flex-1 sm:flex sm:gap-4">
                      <p className="truncate font-medium text-slate-900 sm:w-1/2">
                        {u.nome}
                        {u.id === admin.id && <span className="text-slate-600"> (você)</span>}
                      </p>
                      <p className="truncate text-slate-600">{u.login}</p>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <Selo cor={u.perfil === "administrador" ? "azul" : "cinza"}>{rotuloPerfil(u.perfil)}</Selo>
                      {!u.ativo && <Selo cor="vermelho">Inativo</Selo>}
                    </div>
                    <span aria-hidden className="text-slate-400">›</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Cartao>

          <Cartao className="flex flex-1 flex-col">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">O que cada perfil faz</h2>
            <dl className="flex flex-1 flex-col text-sm">
              {PERFIS.map((p) => (
                <div key={p.valor} className="flex flex-1 items-center gap-4 border-t border-slate-200 py-2.5">
                  <dt className="w-28 shrink-0 font-medium text-slate-900">{p.rotulo}</dt>
                  <dd className="flex-1 text-slate-600 first-letter:uppercase">{p.descricao}</dd>
                  <dd className="shrink-0 text-slate-900 tabular-nums">{lista.filter((u) => u.ativo && u.perfil === p.valor).length}</dd>
                </div>
              ))}
            </dl>
          </Cartao>
        </div>

        <Cartao>
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Novo usuário</h2>
          <FormAcao action={criarUsuario} limparAoConcluir className="space-y-4">
            <Campo rotulo="Nome" htmlFor="nome">
              <Input id="nome" name="nome" autoComplete="off" required />
            </Campo>
            <Campo rotulo="Login" htmlFor="login" dica="Letras minúsculas, números, ponto, _ ou -.">
              <Input
                id="login"
                name="login"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                pattern="[A-Za-z0-9._\-]{3,40}"
                required
              />
            </Campo>
            <Campo rotulo="Senha inicial" htmlFor="senha" dica="Mínimo de 8 caracteres. A pessoa pode trocar depois em Conta.">
              <Input id="senha" name="senha" type="password" autoComplete="new-password" minLength={8} required />
            </Campo>
            <Campo rotulo="Perfil" htmlFor="perfil">
              <Select id="perfil" name="perfil" defaultValue="tecnico">
                {PERFIS.map((p) => (
                  <option key={p.valor} value={p.valor}>
                    {p.rotulo}
                  </option>
                ))}
              </Select>
            </Campo>
            <BotaoEnviar className="w-full">Criar usuário</BotaoEnviar>
          </FormAcao>
        </Cartao>
      </div>
    </>
  );
}
