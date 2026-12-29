import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Campo, Cartao, Input, Select, Titulo } from "@/components/ui";
import { db } from "@/db";
import { usuarios } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth";
import { PERFIS } from "@/lib/perfis";
import { editarUsuario } from "../actions";

export const metadata: Metadata = { title: "Editar usuário" };

export default async function PaginaEditarUsuario({ params }: PageProps<"/admin/usuarios/[id]">) {
  const admin = await exigirAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [u] = await db
    .select({
      id: usuarios.id,
      nome: usuarios.nome,
      login: usuarios.login,
      perfil: usuarios.perfil,
      ativo: usuarios.ativo,
    })
    .from(usuarios)
    .where(eq(usuarios.id, id));
  if (!u) notFound();

  const ehVoceMesmo = u.id === admin.id;

  return (
    <>
      <Link href="/admin/usuarios" className="mb-3 inline-block text-sm text-blue-700">
        ‹ Usuários
      </Link>
      <Titulo descricao={`Login: ${u.login} (não pode ser alterado)`}>{u.nome}</Titulo>

      <Cartao>
        <FormAcao action={editarUsuario.bind(null, u.id)}>
          <div className="mb-4 grid items-start gap-4 sm:grid-cols-2">
            <Campo rotulo="Nome" htmlFor="nome">
              <Input id="nome" name="nome" defaultValue={u.nome} required />
            </Campo>
            <Campo rotulo="Perfil" htmlFor="perfil">
              <Select id="perfil" name="perfil" defaultValue={u.perfil} disabled={ehVoceMesmo}>
                {PERFIS.map((p) => (
                  <option key={p.valor} value={p.valor}>
                    {p.rotulo}
                  </option>
                ))}
              </Select>
              {/* Campo desabilitado não é enviado: repete o valor. */}
              {ehVoceMesmo && <input type="hidden" name="perfil" value={u.perfil} />}
            </Campo>
            <Campo
              rotulo="Nova senha"
              htmlFor="novaSenha"
              dica="Deixe em branco para manter a atual. Ao redefinir, a pessoa sai de todos os aparelhos."
            >
              <Input id="novaSenha" name="novaSenha" type="password" autoComplete="new-password" minLength={8} />
            </Campo>
            <label className="flex items-center gap-2 text-sm text-slate-700 sm:mt-8">
              <input
                type="checkbox"
                name="ativo"
                defaultChecked={u.ativo}
                disabled={ehVoceMesmo}
                className="size-4 rounded border-slate-300"
              />
              Conta ativa (pode entrar no sistema)
            </label>
            {ehVoceMesmo && <input type="hidden" name="ativo" value="on" />}
          </div>
          <BotaoEnviar>Salvar</BotaoEnviar>
        </FormAcao>
      </Cartao>
    </>
  );
}
