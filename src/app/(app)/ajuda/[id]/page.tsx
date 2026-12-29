import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Titulo } from "@/components/ui";
import { acharArtigo, podeLer } from "@/lib/ajuda/artigos";
import { exigirUsuario } from "@/lib/auth";
import { ArtigoComVizinhos } from "../artigo";

export const metadata: Metadata = { title: "Ajuda" };

export default async function PaginaArtigo({ params }: PageProps<"/ajuda/[id]">) {
  const { perfil } = await exigirUsuario();
  const artigo = acharArtigo((await params).id);
  if (!artigo || !podeLer(artigo, perfil)) notFound();

  return (
    <>
      <Link href="/ajuda" className="mb-3 inline-block text-sm text-blue-700">
        ‹ Ajuda
      </Link>
      <Titulo>{artigo.titulo}</Titulo>
      <ArtigoComVizinhos artigo={artigo} perfil={perfil} />
    </>
  );
}
