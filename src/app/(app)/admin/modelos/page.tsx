import type { Metadata } from "next";
import Link from "next/link";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Campo, Cartao, classesBotao, Input, Selo, Titulo } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth";
import { compararModelos, NOME_ANTERIOR, resumirModelo } from "@/lib/modelos";
import { lerConfiguracaoAtual, listarModelos } from "@/lib/modelos-bd";
import { importarModelo, removerModelo, salvarModeloAtual } from "./actions";

export const metadata: Metadata = { title: "Modelos de configuração" };

export default async function PaginaModelos({ searchParams }: { searchParams: Promise<{ usado?: string }> }) {
  await exigirAdmin();
  const { usado } = await searchParams;
  const [atual, modelos] = await Promise.all([lerConfiguracaoAtual(db), listarModelos(db)]);

  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <Link href="/admin" className="mb-3 inline-block text-sm text-blue-700">
          ‹ Administração
        </Link>
        <Titulo descricao="Um modelo guarda a aparência, as origens e os formatos de número. Não leva bens, setores, locais, categorias nem usuários.">
          Modelos de configuração
        </Titulo>
      </div>

      {usado && (
        <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          Configuração trocada: já vale para todos. A de antes ficou guardada como &quot;{NOME_ANTERIOR}&quot;.
        </p>
      )}

      <Cartao className="p-0 sm:p-0">
        <ul className="divide-y divide-slate-100">
          {modelos.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-600">Nenhum modelo guardado ainda.</li>}
          {modelos.map(({ id, nome, modelo }) => (
            <li key={id} className="space-y-2 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span aria-hidden className="flex overflow-hidden rounded-full">
                  {[modelo.aparencia.corPrincipal, modelo.aparencia.corRodape, modelo.aparencia.corDestaque].map((cor, i) => (
                    <span key={i} className="size-4" style={{ backgroundColor: cor }} />
                  ))}
                </span>
                <span className="min-w-0 font-medium break-words text-slate-900">{nome}</span>
                {compararModelos(atual, modelo).length === 0 && <Selo cor="verde">Em uso</Selo>}
              </div>
              <p className="text-xs text-slate-600">{resumirModelo(modelo)}</p>
              <div className="flex flex-wrap items-start gap-2">
                <Link href={`/admin/modelos/${id}`} className={classesBotao("secundario", true)}>
                  Ver e usar
                </Link>
                <a href={`/admin/modelos/${id}/arquivo`} download className={classesBotao("secundario", true)}>
                  Exportar
                </a>
                <details>
                  <summary className={`${classesBotao("fantasma", true)} cursor-pointer list-none`}>Remover…</summary>
                  <FormAcao action={removerModelo.bind(null, id)} className="mt-2">
                    <BotaoEnviar variante="perigo" pequeno textoPendente="Removendo…">
                      Remover de vez
                    </BotaoEnviar>
                  </FormAcao>
                </details>
              </div>
            </li>
          ))}
        </ul>
      </Cartao>

      <Cartao>
        <h2 className="mb-3 font-bold text-slate-900">Salvar a configuração em uso</h2>
        <FormAcao action={salvarModeloAtual} limparAoConcluir>
          <Campo rotulo="Nome do modelo" htmlFor="nome-modelo">
            <Input id="nome-modelo" name="nome" maxLength={80} required placeholder="Ex.: Prefeitura, padrão 2026" />
          </Campo>
          <div className="mt-4 flex flex-wrap gap-2">
            <BotaoEnviar>Salvar modelo</BotaoEnviar>
            <a href="/admin/modelos/atual/arquivo" download className={classesBotao("secundario")}>
              Só exportar
            </a>
          </div>
        </FormAcao>
      </Cartao>

      <Cartao>
        <h2 className="mb-3 font-bold text-slate-900">Importar um modelo</h2>
        <FormAcao action={importarModelo} limparAoConcluir>
          <Campo rotulo="Arquivo .json" htmlFor="arquivo-modelo" dica="O modelo entra na lista. A configuração em uso só muda quando você escolher usá-lo.">
            <Input id="arquivo-modelo" name="arquivo" type="file" accept=".json,application/json" required />
          </Campo>
          <BotaoEnviar className="mt-4" textoPendente="Importando…">
            Importar
          </BotaoEnviar>
        </FormAcao>
      </Cartao>
    </div>
  );
}
