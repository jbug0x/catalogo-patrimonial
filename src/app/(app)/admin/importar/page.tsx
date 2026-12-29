import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Cartao, Titulo } from "@/components/ui";
import { db } from "@/db";
import { categorias, importacoes, locais, setores, usuarios } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth";
import { formatarData } from "@/lib/bens";
import { lerRegras } from "@/lib/regras-bd";
import { ImportarPlanilha } from "./importar-planilha";

export const metadata: Metadata = { title: "Importar planilha" };

export default async function PaginaImportar() {
  await exigirAdmin();
  const nomes = (t: typeof categorias | typeof setores | typeof locais) =>
    db.select({ nome: t.nome }).from(t).where(eq(t.ativo, true)).orderBy(t.nome).then((l) => l.map((x) => x.nome));
  const [cats, sets, locs, { origens }] = await Promise.all([nomes(categorias), nomes(setores), nomes(locais), lerRegras(db)]);
  const anteriores = await db
    .select({
      id: importacoes.id,
      nomeArquivo: importacoes.nomeArquivo,
      resumo: importacoes.resumo,
      criadoEm: importacoes.criadoEm,
      usuario: usuarios.nome,
    })
    .from(importacoes)
    .leftJoin(usuarios, eq(usuarios.id, importacoes.usuarioId))
    .orderBy(desc(importacoes.criadoEm));

  return (
    <div className="max-w-5xl">
      <Link href="/admin" className="mb-3 inline-block text-sm text-blue-700">
        ‹ Administração
      </Link>
      <Titulo descricao="Escolha as tabelas e as colunas de qualquer planilha Excel. Os dados entram como estão; o que estiver estranho vira pendência.">
        Importar planilha
      </Titulo>
      <ImportarPlanilha cadastros={{ categorias: cats, setores: sets, locais: locs, origens: origens.filter((o) => o.ativo) }} />

      {anteriores.length > 0 && (
        <Cartao className="mt-6 p-0 sm:p-0">
          <h2 className="px-4 pt-4 font-bold text-slate-900">Importações feitas</h2>
          <ul className="mt-2 divide-y divide-slate-100">
            {anteriores.map((i) => (
              <li key={i.id}>
                <Link href={`/admin/importar/${i.id}`} className="block px-4 py-2.5 hover:bg-slate-50">
                  <p className="truncate text-sm font-semibold text-slate-900">{i.nomeArquivo}</p>
                  <p className="text-xs text-slate-600">
                    {(i.resumo as { bens: number }).bens} bens · {i.usuario ?? "linha de comando"} · {formatarData(i.criadoEm)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </Cartao>
      )}
    </div>
  );
}
