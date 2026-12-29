import type { Metadata } from "next";
import Link from "next/link";
import { Cartao, classesBotao, Input, Titulo } from "@/components/ui";
import { ARTIGOS, GRUPOS, podeLer } from "@/lib/ajuda/artigos";
import { responder } from "@/lib/ajuda/busca";
import { exigirUsuario } from "@/lib/auth";
import { equilibrar } from "@/lib/colunas";
import { ArtigoComVizinhos, ListaDeArtigos } from "./artigo";

export const metadata: Metadata = { title: "Ajuda" };

const EXEMPLOS = {
  administrador: ["Como crio um novo usuário?", "Como mudo a aparência?", "Como importo uma planilha?"],
  tecnico: ["Como cadastro um bem?", "Como mudo um bem de sala?", "Como dou baixa em um bem?"],
  consulta: ["Como procuro um bem?", "O que é uma pendência?", "Como baixo em Excel?"],
};

export default async function PaginaAjuda({ searchParams }: PageProps<"/ajuda">) {
  const { perfil } = await exigirUsuario();
  const { q } = await searchParams;
  const pergunta = typeof q === "string" ? q.trim() : "";
  const resposta = pergunta ? responder(pergunta, perfil) : null;

  const grupos = GRUPOS.map((g) => ({ nome: g, artigos: ARTIGOS.filter((a) => a.grupo === g && podeLer(a, perfil)) }))
    .filter((g) => g.artigos.length > 0)
    .map((g) => ({ ...g, altura: 70 + g.artigos.length * 41 }));

  return (
    <>
      <Titulo descricao="Pergunte com as suas palavras ou escolha um assunto.">Ajuda</Titulo>

      <form key={pergunta} action="/ajuda" role="search" className="flex gap-2">
        <Input
          name="q"
          type="search"
          defaultValue={pergunta}
          placeholder="O que você quer fazer?"
          aria-label="Pergunta"
          autoComplete="off"
          maxLength={200}
        />
        <button type="submit" className={classesBotao("primario")}>
          Perguntar
        </button>
      </form>

      {resposta ? (
        <div className="mt-4 space-y-3">
          {resposta.artigo && (
            <ArtigoComVizinhos artigo={resposta.artigo} perfil={perfil} titulo={resposta.artigo.titulo} relacionados={resposta.opcoes} />
          )}
          {resposta.restrito && (
            <Cartao>
              <h2 className="font-semibold text-slate-900">{resposta.restrito.titulo}</h2>
              <p className="mt-1 text-slate-700">
                {resposta.restrito.para === "admin"
                  ? "O seu perfil não faz isso. Peça a um Administrador."
                  : "O seu perfil só consulta. Peça a um Técnico ou Administrador."}
              </p>
            </Cartao>
          )}
          {!resposta.artigo && !resposta.restrito && (
            <p role="status" className="text-slate-700">
              {resposta.opcoes.length
                ? "Não tenho certeza do que você procura. Pode ser um destes assuntos:"
                : "Não achei nada sobre isso. Tente com outras palavras ou veja todos os assuntos."}
            </p>
          )}
          {!resposta.artigo && resposta.opcoes.length > 0 && <ListaDeArtigos titulo="Assuntos parecidos" artigos={resposta.opcoes} />}
          <Link href="/ajuda" className="inline-block text-sm text-blue-700 hover:underline">
            Ver todos os assuntos
          </Link>
        </div>
      ) : (
        <>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
            Exemplos:
            {EXEMPLOS[perfil].map((e) => (
              <Link key={e} href={`/ajuda?q=${encodeURIComponent(e)}`} className="text-blue-700 hover:underline">
                {e}
              </Link>
            ))}
          </p>
          <div className="mt-4 flex flex-col gap-2 lg:flex-row">
            {equilibrar(grupos).map((coluna) => (
              <div key={coluna[0].nome} className="flex min-w-0 flex-1 flex-col gap-2">
                {coluna.map((g) => (
                  <ListaDeArtigos key={g.nome} titulo={g.nome} artigos={g.artigos} />
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
