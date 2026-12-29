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
    <div className="max-w-3xl space-y-4">
      <div>
        <Link href="/admin/modelos" className="mb-3 inline-block text-sm text-blue-700">
          ‹ Modelos de configuração
        </Link>
        <Titulo descricao={resumirModelo(modelo)}>{nome}</Titulo>
      </div>

      <Cartao className="space-y-4">
        <h2 className="font-bold text-slate-900">O que muda</h2>
        {mudancas.length === 0 && <p className="text-sm text-slate-700">Nada: esta já é a configuração em uso.</p>}
        {grupos.map((g) => (
          <div key={g}>
            <h3 className="text-sm font-semibold text-slate-700">{g}</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm break-words text-slate-800">
              {mudancas
                .filter((m) => m.grupo === g)
                .map((m) => (
                  <li key={m.texto}>{m.texto}</li>
                ))}
            </ul>
          </div>
        ))}
        {mudancas.length > 0 && (
          <p className="text-sm text-slate-700">
            {antes === depois ? `As pendências continuam ${antes}.` : `As pendências vão de ${antes} para ${depois}.`} Nenhum bem é alterado.
          </p>
        )}
        <FormAcao action={aplicarModelo.bind(null, id)}>
          <div className="flex flex-wrap gap-2">
            {mudancas.length > 0 && <BotaoEnviar textoPendente="Trocando…">Usar este modelo</BotaoEnviar>}
            <a href={`/admin/modelos/${id}/arquivo`} download className={classesBotao("secundario")}>
              Exportar
            </a>
          </div>
        </FormAcao>
        {mudancas.length > 0 && (
          <p className="text-xs text-slate-600">
            Vale para todos os usuários. A configuração de agora fica guardada como &quot;{NOME_ANTERIOR}&quot;, no lugar da que estiver lá, para você poder voltar.
          </p>
        )}
      </Cartao>
    </div>
  );
}
