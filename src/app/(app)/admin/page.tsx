import type { Metadata } from "next";
import Link from "next/link";
import { Cartao, Titulo } from "@/components/ui";
import { exigirAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Administração" };

const ATALHOS = [
  { href: "/admin/importar", titulo: "Importar planilha", texto: "Carregar bens de um .xlsx, com prévia e relatório de pendências." },
  { href: "/admin/cadastros?tipo=locais", titulo: "Locais", texto: "Salas, andares, prédios…" },
  { href: "/admin/cadastros?tipo=setores", titulo: "Setores", texto: "Unidades responsáveis pelos bens." },
  { href: "/admin/cadastros?tipo=categorias", titulo: "Categorias", texto: "Computadores, Monitores, Rede…" },
  { href: "/admin/cadastros?tipo=origens", titulo: "Origens", texto: "De quem é o bem: próprio, cedido…" },
  { href: "/admin/formatos", titulo: "Formatos de número", texto: "Como são os números de patrimônio daqui." },
  { href: "/admin/aparencia", titulo: "Aparência", texto: "Nome, logo e cores da sua instituição." },
  { href: "/admin/modelos", titulo: "Modelos de configuração", texto: "Salvar, exportar, importar e trocar aparência, origens e formatos." },
  { href: "/admin/usuarios", titulo: "Usuários", texto: "Acesso e perfis (Administrador, Técnico, Consulta)." },
];

export default async function PaginaAdmin() {
  await exigirAdmin();
  return (
    <>
      <Titulo>Administração</Titulo>
      <div className="grid gap-3 sm:grid-cols-2">
        {ATALHOS.map((a) => (
          <Link key={a.href} href={a.href}>
            <Cartao className="h-full hover:ring-2 hover:ring-blue-200">
              <p className="font-semibold text-slate-900">{a.titulo}</p>
              <p className="mt-1 text-sm text-slate-600">{a.texto}</p>
            </Cartao>
          </Link>
        ))}
      </div>
    </>
  );
}
