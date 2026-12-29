import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Titulo } from "@/components/ui";
import { db } from "@/db";
import { exigirEditor } from "@/lib/auth";
import { licencasUsadas, obterBem, opcoesDeCadastro } from "@/lib/consultas-bens";
import { lerRegras } from "@/lib/regras-bd";
import { destinoDepoisDeSalvar, lerVoltar } from "@/lib/voltar";
import { FormBem } from "../../form-bem";

export const metadata: Metadata = { title: "Editar bem" };

export default async function PaginaEditarBem({ params, searchParams }: PageProps<"/bens/[id]/editar">) {
  await exigirEditor();
  const { id } = await params;
  const voltar = lerVoltar((await searchParams).voltar);
  if (!z.uuid().safeParse(id).success) notFound();
  const [bem, opcoes, licencas, regras] = await Promise.all([obterBem(id), opcoesDeCadastro(), licencasUsadas(), lerRegras(db)]);
  if (!bem) notFound();
  const volta = destinoDepoisDeSalvar(bem.id, null, voltar);

  // A categoria e a origem atuais aparecem no menu mesmo se foram desativadas.
  const categorias =
    bem.categoriaId && !opcoes.categorias.some((c) => c.id === bem.categoriaId)
      ? [...opcoes.categorias, { id: bem.categoriaId, nome: bem.categoria ?? "?", ativo: false, tipo: bem.tipo ?? "geral" }]
      : opcoes.categorias;
  const pc = bem.computador;

  return (
    <div className="max-w-3xl">
      <Link href={volta} className="mb-3 inline-block text-sm text-blue-700">
        ‹ {volta === voltar ? "Pendências" : "Voltar"}
      </Link>
      <Titulo descricao={`${bem.codigo} · Local e setor mudam pelo botão Mover, que registra o motivo.`}>Editar bem</Titulo>
      <FormBem
        categorias={categorias}
        locais={opcoes.locais}
        setores={opcoes.setores}
        licencas={licencas}
        regras={{ ...regras, origens: regras.origens.filter((o) => o.ativo || o.id === bem.origemId) }}
        voltar={voltar}
        bem={{
          id: bem.id,
          numeroPrincipal: bem.numeros.find((n) => n.tipo === "principal")?.numero ?? "",
          semPatrimonio: bem.semPatrimonio,
          numerosSecundarios: bem.numeros.filter((n) => n.tipo === "secundario").map((n) => n.numero),
          descricao: bem.descricao,
          categoriaId: bem.categoriaId,
          marca: bem.marca,
          modelo: bem.modelo,
          numSerie: bem.numSerie,
          origemId: bem.origemId,
          conservacao: bem.conservacao,
          status: bem.status,
          observacao: bem.observacao,
          computador: pc && {
            nomeRede: pc.nomeRede,
            licenca: pc.licenca,
            guiche: pc.guiche,
            temMonitor: pc.temMonitor,
            monitorMesmoPatrimonio: pc.monitorMesmoPatrimonio,
            monitorSemPatrimonio: pc.monitorSemPatrimonio,
            monitores: pc.monitores.map((m) => (m.monitorId ? (m.numero ?? m.codigo) : m.valorOriginal) ?? "").filter(Boolean),
          },
          fotos: bem.fotos,
        }}
      />
    </div>
  );
}
