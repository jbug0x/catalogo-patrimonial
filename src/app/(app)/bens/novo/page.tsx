import type { Metadata } from "next";
import Link from "next/link";
import { Titulo } from "@/components/ui";
import { exigirEditor } from "@/lib/auth";
import { licencasUsadas, opcoesDeCadastro } from "@/lib/consultas-bens";
import { FormBem } from "../form-bem";

export const metadata: Metadata = { title: "Novo bem" };

export default async function PaginaNovoBem() {
  await exigirEditor();
  const [opcoes, licencas] = await Promise.all([opcoesDeCadastro(), licencasUsadas()]);
  return (
    <div className="max-w-3xl">
      <Link href="/bens" className="mb-3 inline-block text-sm text-blue-700">
        ‹ Bens
      </Link>
      <Titulo>Novo bem</Titulo>
      <FormBem categorias={opcoes.categorias} locais={opcoes.locais} setores={opcoes.setores} licencas={licencas} />
    </div>
  );
}
