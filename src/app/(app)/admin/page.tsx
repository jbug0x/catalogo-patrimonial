import { count, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Cartao, Titulo } from "@/components/ui";
import { db } from "@/db";
import { categorias, formatosNumero, importacoes, locais, modelosConfiguracao, origens, setores, usuarios } from "@/db/schema";
import { lerAparencia } from "@/lib/aparencia-bd";
import { exigirAdmin } from "@/lib/auth";
import { formatarData } from "@/lib/bens";

export const metadata: Metadata = { title: "Administração" };

type ComAtivo = typeof locais | typeof setores | typeof categorias | typeof origens | typeof usuarios;
const contarAtivos = async (t: ComAtivo) => (await db.select({ n: count() }).from(t).where(eq(t.ativo, true)))[0].n;
const contar = async (t: typeof formatosNumero | typeof modelosConfiguracao) => (await db.select({ n: count() }).from(t))[0].n;

export default async function PaginaAdmin() {
  await exigirAdmin();
  const [nLocais, nSetores, nCategorias, nOrigens, nUsuarios, nFormatos, nModelos, [ultima], aparencia] = await Promise.all([
    contarAtivos(locais),
    contarAtivos(setores),
    contarAtivos(categorias),
    contarAtivos(origens),
    contarAtivos(usuarios),
    contar(formatosNumero),
    contar(modelosConfiguracao),
    db.select({ em: importacoes.criadoEm }).from(importacoes).orderBy(desc(importacoes.criadoEm)).limit(1),
    lerAparencia(),
  ]);

  const grupos = [
    {
      titulo: "Cadastros",
      itens: [
        { href: "/admin/cadastros?tipo=locais", titulo: "Locais", texto: "Salas, andares, prédios…", agora: nLocais },
        { href: "/admin/cadastros?tipo=setores", titulo: "Setores", texto: "Unidades responsáveis pelos bens.", agora: nSetores },
        { href: "/admin/cadastros?tipo=categorias", titulo: "Categorias", texto: "Computadores, Monitores, Rede…", agora: nCategorias },
        { href: "/admin/cadastros?tipo=origens", titulo: "Origens", texto: "De quem é o bem: próprio, cedido…", agora: nOrigens },
      ],
    },
    {
      titulo: "Configuração",
      itens: [
        { href: "/admin/formatos", titulo: "Formatos de número", texto: "Como são os números de patrimônio daqui.", agora: nFormatos },
        { href: "/admin/aparencia", titulo: "Aparência", texto: "Nome, logo e cor da sua instituição.", agora: aparencia.nomeSistema },
        { href: "/admin/modelos", titulo: "Modelos de configuração", texto: "Salvar, exportar, importar e trocar aparência, origens e formatos.", agora: nModelos },
      ],
    },
    {
      titulo: "Acesso e dados",
      itens: [
        { href: "/admin/usuarios", titulo: "Usuários", texto: "Acesso e perfis.", agora: nUsuarios },
        {
          href: "/admin/importar",
          titulo: "Importar planilha",
          texto: "Carregar bens de um .xlsx, com prévia e relatório de pendências.",
          agora: ultima ? `Última em ${formatarData(ultima.em)}` : "Nenhuma ainda",
        },
      ],
    },
  ];

  return (
    <>
      <Titulo descricao="O que está em uso agora. Clique para mudar.">Administração</Titulo>
      <div className="space-y-2">
        {grupos.map((g) => (
          <Cartao key={g.titulo} className="p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">{g.titulo}</h2>
            <ul className="text-sm">
              {g.itens.map((i) => (
                <li key={i.href} className="border-t border-slate-200">
                  <Link href={i.href} className="group flex items-center gap-4 py-2.5">
                    <span className="min-w-0 flex-1 sm:flex sm:gap-4">
                      <span className="block font-medium text-slate-900 group-hover:underline sm:w-52 sm:shrink-0">{i.titulo}</span>
                      <span className="block text-slate-600">{i.texto}</span>
                    </span>
                    <span className="max-w-[45%] shrink-0 text-right text-slate-900 tabular-nums">{i.agora}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Cartao>
        ))}
      </div>
    </>
  );
}
