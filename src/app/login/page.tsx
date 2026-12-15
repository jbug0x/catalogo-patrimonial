import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Campo, Input } from "@/components/ui";
import { obterUsuarioAtual } from "@/lib/auth";
import { entrar } from "./actions";

export const metadata: Metadata = { title: "Entrar" };

export default async function PaginaLogin() {
  if (await obterUsuarioAtual()) redirect("/");

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-xl bg-blue-700 text-lg font-bold text-white">
            CP
          </div>
          <h1 className="text-xl font-semibold text-slate-900">Catálogo Patrimonial</h1>
          <p className="mt-1 text-sm text-slate-600">Entre com o login e a senha que o admin criou para você.</p>
        </div>

        <FormAcao
          action={entrar}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"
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
      </div>
    </main>
  );
}
