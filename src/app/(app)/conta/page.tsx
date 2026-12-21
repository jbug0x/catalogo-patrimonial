import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Campo, Cartao, Input, Titulo } from "@/components/ui";
import { exigirUsuario } from "@/lib/auth";
import { trocarSenha } from "./actions";
import { rotuloPerfil } from "@/lib/perfis";

export const metadata: Metadata = { title: "Minha conta" };

export default async function PaginaConta() {
  const usuario = await exigirUsuario();

  return (
    <>
      <Titulo descricao={`Login: ${usuario.login} · Perfil: ${rotuloPerfil(usuario.perfil)}`}>
        Minha conta
      </Titulo>

      <Cartao className="max-w-md">
        <h2 className="mb-3 font-medium text-slate-900">Trocar senha</h2>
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
    </>
  );
}
