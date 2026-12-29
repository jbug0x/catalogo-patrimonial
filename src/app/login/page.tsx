import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BotaoTema, Marca, Rodape } from "@/components/cabecalho";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Campo, Input } from "@/components/ui";
import { enderecoDaLogo, lerAparencia } from "@/lib/aparencia-bd";
import { obterUsuarioAtual } from "@/lib/auth";
import { lerTema } from "@/lib/tema-cookie";
import { entrar } from "./actions";

export const metadata: Metadata = { title: "Entrar" };

export default async function PaginaLogin() {
  if (await obterUsuarioAtual()) redirect("/");
  const [aparencia, tema] = await Promise.all([lerAparencia(), lerTema()]);
  const orgao = [aparencia.orgaoSuperior, aparencia.orgaoSuperiorDescricao].filter(Boolean).join(", ");

  return (
    <div className="flex min-h-dvh flex-col">
      <main className="grid flex-1 md:grid-cols-[1.25fr_1fr]">
        <div className="flex flex-col justify-between gap-8 border-b border-slate-200 bg-linear-to-br from-blue-200 to-superficie to-60% p-6 sm:p-10 md:border-r md:border-b-0">
          <Marca textos={{ ...aparencia, nomeSistema: aparencia.instituicao || aparencia.nomeSistema, unidade: "" }} logo={aparencia.logo && enderecoDaLogo(aparencia.logo)} />
          <div>
            <h1 className="max-w-[12ch] text-4xl leading-[1.05] font-light tracking-[-0.045em] text-balance text-slate-900 sm:text-5xl lg:text-7xl">
              {aparencia.nomeSistema}
            </h1>
            {aparencia.unidade && <p className="mt-3 text-lg text-slate-700">{aparencia.unidade}</p>}
          </div>
          {(aparencia.instituicaoDescricao || orgao) && (
            <p className="max-w-md text-sm text-slate-600">
              {aparencia.instituicaoDescricao}
              {orgao && <span className="block">{orgao}</span>}
            </p>
          )}
        </div>
        <div className="flex flex-col p-6 sm:p-10">
          <div className="-mt-2 -mr-2 self-end">
            <BotaoTema tema={tema} />
          </div>
          <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center">
            <h2 className="mb-5 text-2xl font-light tracking-tight text-slate-900">Entrar</h2>
            <FormAcao action={entrar} className="space-y-4">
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
            <p className="mt-5 text-sm text-slate-600">Esqueceu a senha ou não tem acesso? Peça a um administrador.</p>
          </div>
        </div>
      </main>
      <Rodape codigoFonte={aparencia.codigoFonte} />
    </div>
  );
}
