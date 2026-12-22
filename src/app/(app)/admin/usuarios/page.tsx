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

      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <Cartao className="self-start p-0 sm:p-0">
          <ul className="divide-y divide-slate-100">
            {lista.map((u) => (
              <li key={u.id}>
                <Link
                  href={`/admin/usuarios/${u.id}`}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-900">
                      {u.nome}
                      {u.id === admin.id && <span className="text-slate-600"> (você)</span>}
                    </p>
                    <p className="truncate text-sm text-slate-600">{u.login}</p>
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

        <Cartao>
          <h2 className="mb-3 font-bold text-slate-900">Novo usuário</h2>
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
                    {p.rotulo}: {p.descricao}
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
