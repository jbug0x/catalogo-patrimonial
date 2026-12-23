import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Campo, Cartao, classesBotao, Textarea, Titulo } from "@/components/ui";
import { exigirAdmin } from "@/lib/auth";
import { obterBem } from "@/lib/consultas-bens";
import { comVoltar, lerVoltar } from "@/lib/voltar";
import { excluir } from "../../actions";

export const metadata: Metadata = { title: "Excluir bem" };

export default async function PaginaExcluirBem({ params, searchParams }: PageProps<"/bens/[id]/excluir">) {
  await exigirAdmin();
  const { id } = await params;
  const voltar = lerVoltar((await searchParams).voltar);
  if (!z.uuid().safeParse(id).success) notFound();
  const bem = await obterBem(id);
  if (!bem) notFound();

  const ficha = comVoltar(`/bens/${bem.id}`, voltar);
  const numero = bem.numeros.find((n) => n.tipo === "principal")?.numero;
  const dados: [string, string | null | undefined][] = [
    ["Código", bem.codigo],
    ["Patrimônio", numero ?? "sem número"],
    ["Descrição", bem.descricao],
    ["Nome na rede", bem.computador?.nomeRede],
    ["Nº de série", bem.numSerie],
    ["Local", bem.local],
    ["Setor", bem.setor],
  ];
  const nFotos = bem.fotos.length;

  return (
    <div className="max-w-lg">
      <Link href={ficha} className="mb-3 inline-block text-sm text-blue-700">
        ‹ Voltar
      </Link>
      <Titulo>Excluir bem</Titulo>
      <Cartao className="space-y-4">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {dados.map(
            ([rotulo, valor]) =>
              valor && (
                <div key={rotulo} className="contents">
                  <dt className="text-slate-600">{rotulo}</dt>
                  <dd className="font-medium break-words text-slate-900">{valor}</dd>
                </div>
              ),
          )}
        </dl>
        <div className="space-y-1 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900">
          <p>
            <b>Não dá para desfazer.</b> O bem sai do sistema com{" "}
            {nFotos ? `os números, o histórico e ${nFotos === 1 ? "a foto" : `as ${nFotos} fotos`}` : "os números e o histórico"}.
          </p>
          {bem.usadoPor.length > 0 && (
            <p>
              Ele é o monitor de {bem.usadoPor.map((p) => p.nomeRede ?? "um computador").join(", ")}, que pode ficar com
              pendência de monitor.
            </p>
          )}
        </div>
        <p className="text-sm text-slate-700">
          Use só para cadastro errado ou repetido. Se o bem existiu e saiu de uso, edite e escolha o status “Baixado”.
        </p>
        <FormAcao action={excluir.bind(null, bem.id, voltar)} className="space-y-4">
          <Campo rotulo="Motivo *" htmlFor="motivo">
            <Textarea id="motivo" name="motivo" rows={2} minLength={3} maxLength={500} required defaultValue="Cadastrado por engano" />
          </Campo>
          <div className="flex gap-2">
            <BotaoEnviar variante="perigo" className="flex-1" textoPendente="Excluindo…">
              Excluir definitivamente
            </BotaoEnviar>
            <Link href={ficha} className={classesBotao("secundario")}>
              Cancelar
            </Link>
          </div>
        </FormAcao>
      </Cartao>
    </div>
  );
}
