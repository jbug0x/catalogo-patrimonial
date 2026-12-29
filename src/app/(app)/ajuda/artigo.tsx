import Link from "next/link";
import { Cartao, classesBotao } from "@/components/ui";
import type { Perfil } from "@/db/schema";
import { acharArtigo, ARTIGOS, podeLer, type Artigo } from "@/lib/ajuda/artigos";

/** Texto do manual: **negrito** e `código`. */
function Texto({ children }: { children: string }) {
  return children.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((p, i) =>
    p.startsWith("**") ? (
      <b key={i} className="font-semibold text-slate-900">
        {p.slice(2, -2)}
      </b>
    ) : p.startsWith("`") ? (
      <code key={i} className="rounded bg-slate-100 px-1 font-mono text-sm">
        {p.slice(1, -1)}
      </code>
    ) : (
      p
    ),
  );
}

/** O passo a passo, com o botão que leva à tela. */
export function CorpoDoArtigo({ artigo }: { artigo: Artigo }) {
  return (
    <div className="max-w-[75ch] space-y-4 text-[0.9375rem] leading-relaxed text-slate-700">
      <p>
        <Texto>{artigo.resumo}</Texto>
      </p>
      {artigo.passos && (
        <ol className="list-decimal space-y-1.5 pl-6 marker:font-medium marker:text-slate-500">
          {artigo.passos.map((p) => (
            <li key={p} className="pl-1">
              <Texto>{p}</Texto>
            </li>
          ))}
        </ol>
      )}
      {artigo.notas && (
        <div className={artigo.passos && "border-t border-slate-200 pt-4"}>
          {artigo.passos && <h3 className="mb-2 text-sm font-semibold text-slate-900">Bom saber</h3>}
          <ul className="list-disc space-y-1.5 pl-6 marker:text-slate-400">
            {artigo.notas.map((n) => (
              <li key={n} className="pl-1">
                <Texto>{n}</Texto>
              </li>
            ))}
          </ul>
        </div>
      )}
      {artigo.ir && (
        <Link href={artigo.ir.href} className={classesBotao("primario")}>
          {artigo.ir.rotulo}
        </Link>
      )}
    </div>
  );
}

/** Lista com título. Estica com a coluna, e as linhas dividem a altura entre si. */
export function ListaDeArtigos({ titulo, artigos }: { titulo: string; artigos: Artigo[] }) {
  return (
    <Cartao className="flex flex-auto flex-col p-4 sm:p-5">
      <h2 className="mb-3 text-sm font-semibold text-slate-900">{titulo}</h2>
      <ul className="flex flex-1 flex-col text-sm">
        {artigos.map((a) => (
          <li key={a.id} className="flex max-h-16 flex-auto border-t border-slate-200">
            <Link href={`/ajuda/${a.id}`} className="flex flex-1 items-center gap-3 py-2.5 hover:text-slate-900 hover:underline">
              {a.titulo}
            </Link>
          </li>
        ))}
      </ul>
    </Cartao>
  );
}

/** Altura aproximada do texto na tela, em pixels. */
function alturaDoArtigo(a: Artigo) {
  const linhas = [a.resumo, ...(a.passos ?? []), ...(a.notas ?? [])].reduce((s, t) => s + Math.ceil(t.length / 85), 0);
  return 40 + linhas * 31 + (a.notas ? 60 : 0) + (a.ir ? 55 : 0);
}

/** O artigo e, ao lado, outros assuntos: os relacionados primeiro, e tantos quantos a altura dele comporta. */
export function ArtigoComVizinhos({ artigo, perfil, titulo, relacionados }: { artigo: Artigo; perfil: Perfil; titulo?: string; relacionados?: Artigo[] }) {
  const perto = relacionados ?? (artigo.veja ?? []).flatMap((id) => acharArtigo(id) ?? []);
  const doGrupo = ARTIGOS.filter((a) => a.grupo === artigo.grupo);
  const cabem = Math.max(3, perto.length, Math.floor((alturaDoArtigo(artigo) - 70) / 43));
  const vizinhos = [...new Set([...perto, ...doGrupo])].filter((a) => a !== artigo && podeLer(a, perfil)).slice(0, cabem);
  return (
    <div className="grid gap-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Cartao>
        {titulo && <h2 className="mb-3 text-xl font-light tracking-[-0.02em] text-slate-900">{titulo}</h2>}
        <CorpoDoArtigo artigo={artigo} />
      </Cartao>
      {vizinhos.length > 0 && (
        <div className="flex min-w-0 flex-col">
          <ListaDeArtigos titulo="Veja também" artigos={vizinhos} />
        </div>
      )}
    </div>
  );
}
