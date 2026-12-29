import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Campo, Cartao, Input, Titulo } from "@/components/ui";
import { exigirUsuario } from "@/lib/auth";
import { Dados } from "../bens/[id]/dados";
import { trocarSenha } from "./actions";
import { PERFIS, rotuloPerfil } from "@/lib/perfis";

export const metadata: Metadata = { title: "Minha conta" };

export default async function PaginaConta() {
  const usuario = await exigirUsuario();

  return (
    <>
      <Titulo descricao="Seus dados de acesso e a sua senha.">Minha conta</Titulo>

      <div className="grid gap-2 lg:grid-cols-2">
        <Cartao className="flex flex-col">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Seus dados</h2>
          <Dados
            colunas={false}
            dados={[
              { rotulo: "Nome", valor: usuario.nome },
              { rotulo: "Login", valor: usuario.login },
              { rotulo: "Perfil", valor: rotuloPerfil(usuario.perfil) },
              { rotulo: "O que pode fazer", valor: <span className="inline-block first-letter:uppercase">{PERFIS.find((p) => p.valor === usuario.perfil)?.descricao}</span> },
            ]}
          />
          <p className="border-t border-slate-200 pt-3 text-xs text-slate-600">Nome e perfil são mudados por um Administrador.</p>
        </Cartao>

        <Cartao>
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Trocar senha</h2>
          <FormAcao action={trocarSenha} limparAoConcluir className="space-y-4">
            <Campo rotulo="Senha atual" htmlFor="senhaAtual">
              <Input id="senhaAtual" name="senhaAtual" type="password" autoComplete="current-password" required />
            </Campo>
            <Campo rotulo="Nova senha" htmlFor="novaSenha" dica="Mínimo de 8 caracteres.">
              <Input id="novaSenha" name="novaSenha" type="password" autoComplete="new-password" minLength={8} required />
            </Campo>
            <Campo rotulo="Confirme a nova senha" htmlFor="confirmacao">
              <Input id="confirmacao" name="confirmacao" type="password" autoComplete="new-password" minLength={8} required />
            </Campo>
            <BotaoEnviar>Salvar nova senha</BotaoEnviar>
          </FormAcao>
        </Cartao>
      </div>
    </>
  );
}
