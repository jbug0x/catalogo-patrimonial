import type { Metadata } from "next";
import Link from "next/link";
import { Titulo } from "@/components/ui";
import { exigirUsuario } from "@/lib/auth";
import { categoriasUsadas } from "@/lib/consultas-itens";
import { opcoesDeLocal } from "@/lib/locais";
import { FormItem } from "../form-item";

export const metadata: Metadata = { title: "Novo item" };

export default async function PaginaNovoItem() {
  await exigirUsuario();
  const [opcoes, categorias] = await Promise.all([opcoesDeLocal(), categoriasUsadas()]);

  return (
    <>
      <Link href="/itens" className="mb-3 inline-block text-sm text-blue-700">
        ‹ Itens
      </Link>
      <Titulo descricao="Campos com * são obrigatórios.">Novo item</Titulo>
      <FormItem opcoes={opcoes} categorias={categorias} />
    </>
  );
}
