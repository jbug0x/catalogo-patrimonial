import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Cartao, classesBotao, Titulo } from "@/components/ui";
import { db } from "@/db";
import { exigirAdmin } from "@/lib/auth";
import { compararModelos, NOME_ANTERIOR, regrasComModelo, resumirModelo } from "@/lib/modelos";
import { lerConfiguracaoAtual, lerModelo, origensEmUso } from "@/lib/modelos-bd";
import { detectarPendencias } from "@/lib/pendencias";
import { bensParaPendencias } from "@/lib/pendencias-bd";
import { lerRegras } from "@/lib/regras-bd";
import { aplicarModelo } from "../actions";

export const metadata: Metadata = { title: "Usar modelo" };

export default async function PaginaModelo({ params }: { params: Promise<{ id: string }> }) {
  await exigirAdmin();
  const { id } = await params;
  const escolhido = z.uuid().safeParse(id).success ? await lerModelo(db, id) : null;
  if (!escolhido) notFound();
  const { nome, modelo } = escolhido;

  const [atual, uso, regras, bens] = await Promise.all([lerConfiguracaoAtual(db), origensEmUso(db), lerRegras(db), bensParaPendencias(db)]);
  const mudancas = compararModelos(atual, modelo, (o) => uso.has(o));
  const grupos = [...new Set(mudancas.map((m) => m.grupo))];
  const antes = detectarPendencias(bens, regras).length;
  const depois = detectarPendencias(bens, regrasComModelo(regras, modelo)).length;

  return (
    <>
      <Link href="/admin/modelos" className="mb-3 inline-block text-sm text-blue-700">
        ‹ Modelos de configuração
      </Link>
      <Titulo descricao={resumirModelo(modelo)}>{nome}</Titulo>

      <div className="space-y-2">
        <Cartao className="space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">O que muda</h2>
          {mudancas.length === 0 && <p className="text-sm text-slate-700">Nada: esta já é a configuração em uso.</p>}
          {grupos.map((g) => (
            <div key={g}>
              <h3 className="text-sm font-medium text-slate-900">{g}</h3>
              <ul className="mt-2 text-sm break-words text-slate-700">
                {mudancas
                  .filter((m) => m.grupo === g)
                  .map((m) => (
                    <li key={m.texto} className="border-t border-slate-200 py-2">{m.texto}</li>
                  ))}
              </ul>
            </div>
          ))}
        </Cartao>

        <Cartao className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1 text-sm text-slate-700">
            {mudancas.length > 0 ? (
              <>
                <p className="text-slate-900">
                  {antes === depois ? `As pendências continuam ${antes}.` : `As pendências vão de ${antes} para ${depois}.`} Nenhum bem é alterado.
                </p>
                <p className="text-xs text-slate-600">
                  Vale para todos os usuários. A configuração de agora fica guardada como &quot;{NOME_ANTERIOR}&quot;, no lugar da que estiver lá, para você poder voltar.
                </p>
              </>
            ) : (
              <p>Baixe o arquivo para usar em outra instalação.</p>
            )}
          </div>
          <FormAcao action={aplicarModelo.bind(null, id)} className="shrink-0">
            <div className="flex flex-wrap gap-2">
              {mudancas.length > 0 && <BotaoEnviar textoPendente="Trocando…">Usar este modelo</BotaoEnviar>}
              <a href={`/admin/modelos/${id}/arquivo`} download className={classesBotao("secundario")}>
                Exportar
              </a>
            </div>
          </FormAcao>
        </Cartao>
      </div>
    </>
  );
}
