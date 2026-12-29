import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Campo, Cartao, Select, Textarea, Titulo } from "@/components/ui";
import { exigirEditor } from "@/lib/auth";
import { obterBem, opcoesDeCadastro } from "@/lib/consultas-bens";
import { destinoDepoisDeSalvar, lerVoltar } from "@/lib/voltar";
import { moverBem } from "../../actions";
import { Historico, itensDoHistorico } from "../historico";

export const metadata: Metadata = { title: "Mover bem" };

export default async function PaginaMoverBem({ params, searchParams }: PageProps<"/bens/[id]/mover">) {
  await exigirEditor();
  const { id } = await params;
  const voltar = lerVoltar((await searchParams).voltar);
  if (!z.uuid().safeParse(id).success) notFound();
  const [bem, opcoes] = await Promise.all([obterBem(id), opcoesDeCadastro()]);
  if (!bem) notFound();
  const volta = destinoDepoisDeSalvar(bem.id, null, voltar);

  const numero = bem.numeros.find((n) => n.tipo === "principal")?.numero ?? bem.codigo;
  // O local/setor atual aparece no menu mesmo se foi desativado.
  const comAtual = (lista: { id: string; nome: string }[], id: string | null, nome: string | null) =>
    id && !lista.some((x) => x.id === id) ? [...lista, { id, nome: `${nome} (inativo)` }] : lista;

  return (
    <>
      <Link href={volta} className="mb-3 inline-block text-sm text-blue-700">
        ‹ {volta === voltar ? "Pendências" : "Voltar"}
      </Link>
      <Titulo descricao={`${numero} · ${bem.descricao}`}>Mover bem</Titulo>
      <div className="grid gap-2 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Cartao>
          <p className="mb-4 text-sm text-slate-600">
            Agora: <b>{bem.local ?? "sem local"}</b> · setor <b>{bem.setor ?? "sem setor"}</b>
          </p>
          <FormAcao action={moverBem.bind(null, bem.id, voltar)} className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Novo local" htmlFor="localId">
              <Select id="localId" name="localId" defaultValue={bem.localId ?? ""}>
                <option value="">(sem local)</option>
                {comAtual(opcoes.locais, bem.localId, bem.local).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nome}
                  </option>
                ))}
              </Select>
            </Campo>
            <Campo rotulo="Setor" htmlFor="setorId">
              <Select id="setorId" name="setorId" defaultValue={bem.setorId ?? ""}>
                <option value="">(sem setor)</option>
                {comAtual(opcoes.setores, bem.setorId, bem.setor).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                  </option>
                ))}
              </Select>
            </Campo>
            <div className="sm:col-span-2">
            <Campo rotulo="Motivo *" htmlFor="motivo" dica="Ex.: troca de estação de trabalho, manutenção, devolução.">
              <Textarea id="motivo" name="motivo" rows={3} minLength={3} maxLength={500} required defaultValue={!bem.localId || !bem.setorId ? "Preenchimento de local/setor que faltava" : undefined} />
            </Campo>
            </div>
            <BotaoEnviar className="justify-self-stretch sm:justify-self-start">Registrar movimentação</BotaoEnviar>
          </FormAcao>
        </Cartao>
        <Cartao className="flex flex-col">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Histórico</h2>
          <Historico itens={itensDoHistorico(bem)} />
        </Cartao>
      </div>
    </>
  );
}
