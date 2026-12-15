import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Titulo } from "@/components/ui";
import { exigirUsuario } from "@/lib/auth";
import { categoriasUsadas, obterItem } from "@/lib/consultas-itens";
import { opcoesDeLocal } from "@/lib/locais";
import { FormItem } from "../../form-item";

export const metadata: Metadata = { title: "Editar item" };

export default async function PaginaEditarItem({ params }: PageProps<"/itens/[id]/editar">) {
  await exigirUsuario();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const item = await obterItem(id);
  if (!item) notFound();
  const [opcoes, categorias] = await Promise.all([opcoesDeLocal(item.salaId), categoriasUsadas()]);

  return (
    <>
      <Link href={`/itens/${id}`} className="mb-3 inline-block text-sm text-blue-700">
        ‹ Patrimônio {item.numPatrimonio}
      </Link>
      <Titulo>Editar item</Titulo>
      <FormItem
        opcoes={opcoes}
        categorias={categorias}
        item={{
          id: item.id,
          numPatrimonio: item.numPatrimonio,
          numSerie: item.numSerie,
          descricao: item.descricao,
          categoria: item.categoria,
          estado: item.estado,
          observacao: item.observacao,
          salaId: item.salaId,
          setorId: item.setorId,
          fotos: item.fotos,
        }}
      />
    </>
  );
}
