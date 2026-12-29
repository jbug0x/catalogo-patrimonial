import type { Metadata } from "next";
import Link from "next/link";
import { Titulo } from "@/components/ui";
import { enderecoDaLogo, lerAparencia } from "@/lib/aparencia-bd";
import { exigirAdmin } from "@/lib/auth";
import { FormAparencia } from "./form-aparencia";

export const metadata: Metadata = { title: "Aparência" };

export default async function PaginaAparencia() {
  await exigirAdmin();
  const { logo, ...aparencia } = await lerAparencia();
  return (
    <>
      <Link href="/admin" className="mb-3 inline-block text-sm text-blue-700">
        ‹ Administração
      </Link>
      <Titulo descricao="Nome, logo e cores da sua instituição. Vale para todos os usuários e para a tela de login.">Aparência</Titulo>
      <FormAparencia inicial={aparencia} logoAtual={logo && enderecoDaLogo(logo)} />
    </>
  );
}
