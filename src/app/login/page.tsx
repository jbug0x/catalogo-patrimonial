import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Cabecalho, NomeDoSistema, Rodape } from "@/components/cabecalho";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Campo, Cartao, Input, Titulo } from "@/components/ui";
import { enderecoDaLogo, lerAparencia } from "@/lib/aparencia-bd";
import { obterUsuarioAtual } from "@/lib/auth";
import { entrar } from "./actions";

export const metadata: Metadata = { title: "Entrar" };

export default async function PaginaLogin() {
  if (await obterUsuarioAtual()) redirect("/");
  const aparencia = await lerAparencia();

  return (
    <div className="flex min-h-dvh flex-col">
      <Cabecalho textos={aparencia} logo={aparencia.logo && enderecoDaLogo(aparencia.logo)}>
        <NomeDoSistema textos={aparencia} />
      </Cabecalho>
      <main className="flex flex-1 items-start justify-center px-4 py-10 sm:py-16">
        <Cartao className="w-full max-w-md sm:p-7">
        <Titulo descricao="Entre com o login e a senha que o administrador criou para você.">Entrar no sistema</Titulo>

        <FormAcao
          action={entrar}
          className="space-y-4"
        >
          <Campo rotulo="Login" htmlFor="login">
            <Input
              id="login"
              name="login"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
            />
          </Campo>
          <Campo rotulo="Senha" htmlFor="senha">
            <Input id="senha" name="senha" type="password" autoComplete="current-password" required />
          </Campo>
          <BotaoEnviar className="w-full" textoPendente="Entrando…">Entrar</BotaoEnviar>
        </FormAcao>
        <p className="mt-4 text-sm text-slate-600">Acesso só para usuários cadastrados. Esqueceu a senha? Peça a um administrador.</p>
        </Cartao>
      </main>
      <Rodape textos={aparencia} codigoFonte={aparencia.codigoFonte} />
    </div>
  );
}
