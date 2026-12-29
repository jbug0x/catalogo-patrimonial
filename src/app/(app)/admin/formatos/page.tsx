import type { Metadata } from "next";
import Link from "next/link";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Cartao, Selo, Titulo } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth";
import { pendenciasDoBanco } from "@/lib/pendencias-bd";
import { descreverFormato } from "@/lib/regras";
import { lerRegras } from "@/lib/regras-bd";
import { removerFormato, salvarFormato } from "./actions";
import { CamposFormato } from "./campos-formato";
import { TestarNumero } from "./testar-numero";

export const metadata: Metadata = { title: "Formatos de número" };

export default async function PaginaFormatos() {
  await exigirAdmin();
  const [regras, pendencias] = await Promise.all([lerRegras(db), pendenciasDoBanco(db)]);
  const { formatos } = regras;
  const ativas = regras.origens.filter((o) => o.ativo);
  const nomeDaOrigem = (id: string) => regras.origens.find((o) => o.id === id)?.nome;
  const fora = pendencias.filter((p) => p.tipo === "numero_fora_padrao").length;

  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <Link href="/admin" className="mb-3 inline-block text-sm text-blue-700">
          ‹ Administração
        </Link>
        <Titulo descricao="Como são os números de patrimônio daqui. Número que não segue nenhum formato é salvo do mesmo jeito e vira pendência. Mudar aqui não altera nenhum bem.">
          Formatos de número
        </Titulo>
      </div>

      <Cartao className="p-0 sm:p-0">
        <ul className="divide-y divide-slate-100">
          {formatos.length === 0 && (
            <li className="px-4 py-6 text-center text-sm text-slate-600">Nenhum formato cadastrado: qualquer número é aceito.</li>
          )}
          {formatos.map((f) => (
            <li key={f.id} className="px-4 py-2.5">
              <details>
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 select-none">
                  <span className="text-slate-900">{f.nome}</span>
                  {f.origemId && <Selo cor="azul">Só {nomeDaOrigem(f.origemId)}</Selo>}
                  <span className="ml-auto text-xs text-slate-600">{descreverFormato(f)}</span>
                  <span className="text-sm text-blue-700">Editar</span>
                </summary>
                <div className="mt-3 space-y-3 pb-1">
                  <FormAcao action={salvarFormato.bind(null, f.id)}>
                    <CamposFormato origens={regras.origens.filter((o) => o.ativo || o.id === f.origemId)} formato={f} />
                    <BotaoEnviar variante="secundario" className="mt-3">
                      Salvar
                    </BotaoEnviar>
                  </FormAcao>
                  <FormAcao action={removerFormato.bind(null, f.id)}>
                    <BotaoEnviar variante="perigo" pequeno textoPendente="Removendo…">
                      Remover este formato
                    </BotaoEnviar>
                  </FormAcao>
                </div>
              </details>
            </li>
          ))}
        </ul>
        {fora > 0 && (
          <p className="border-t border-slate-100 px-4 py-2.5 text-sm text-slate-700">
            {fora === 1 ? "1 número cadastrado não segue" : `${fora} números cadastrados não seguem`} nenhum desses formatos.{" "}
            <Link href="/pendencias?tipo=numero_fora_padrao" className="font-medium text-blue-700">
              Ver nas pendências
            </Link>
          </p>
        )}
      </Cartao>

      <Cartao>
        <h2 className="mb-3 font-bold text-slate-900">Novo formato</h2>
        <FormAcao action={salvarFormato.bind(null, null)} limparAoConcluir>
          <CamposFormato origens={ativas} />
          <BotaoEnviar className="mt-4">Adicionar</BotaoEnviar>
        </FormAcao>
      </Cartao>

      <TestarNumero origens={ativas} formatos={formatos} />
    </div>
  );
}
