"use server";

import { count } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { bens } from "@/db/schema";
import { exigirAdmin, ipDaRequisicao } from "@/lib/auth";
import { ErroImportacao, executarImportacao, hashDoArquivo, importacaoExistente } from "@/lib/importacao/executar";
import { bensDoPlanoParaPendencias, planejarImportacao } from "@/lib/importacao/planejar";
import { ErroPlanilha, lerPlanilha } from "@/lib/importacao/planilha";
import { detectarPendencias, type Pendencia } from "@/lib/pendencias";

const TAMANHO_MAXIMO = 10 * 1024 * 1024;

export type Previa = {
  erro?: string;
  hash?: string;
  nomeArquivo?: string;
  jaImportadoEm?: string;
  bensNoBanco?: number;
  abas?: { aba: string; bens: number }[];
  abasIgnoradas?: string[];
  setores?: string[];
  locais?: string[];
  categorias?: string[];
  observacoes?: { aba: string; linha: number; textos: string[] }[];
  pendencias?: Pendencia[];
};

async function lerArquivo(dados: FormData) {
  const arquivo = dados.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) throw new ErroPlanilha("Escolha a planilha (.xlsx).");
  if (arquivo.size > TAMANHO_MAXIMO) throw new ErroPlanilha("Arquivo maior que 10 MB.");
  if (!/\.xlsx$/i.test(arquivo.name)) throw new ErroPlanilha("O arquivo precisa ser .xlsx.");
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const plano = planejarImportacao(await lerPlanilha(bytes));
  return { nome: arquivo.name.slice(0, 200), bytes, hash: hashDoArquivo(bytes), plano };
}

/** Lê a planilha e devolve o que seria importado, sem gravar nada. */
export async function analisarPlanilha(_: Previa, dados: FormData): Promise<Previa> {
  await exigirAdmin();
  try {
    const { nome, hash, plano } = await lerArquivo(dados);
    const [existente, [{ n }]] = await Promise.all([
      importacaoExistente(db, hash),
      db.select({ n: count() }).from(bens),
    ]);
    return {
      hash,
      nomeArquivo: nome,
      jaImportadoEm: existente?.criadoEm.toISOString(),
      bensNoBanco: n,
      abas: plano.abas,
      abasIgnoradas: plano.abasIgnoradas,
      setores: plano.setores,
      locais: plano.locais,
      categorias: plano.categorias,
      observacoes: plano.bens
        .filter((b) => b.observacoes.length)
        .map((b) => ({ aba: b.aba, linha: b.linha, textos: b.observacoes })),
      pendencias: detectarPendencias(bensDoPlanoParaPendencias(plano)),
    };
  } catch (erro) {
    if (erro instanceof ErroPlanilha) return { erro: erro.message };
    throw erro;
  }
}

/** Grava a importação. Recebe o mesmo arquivo de novo e confere que é o da prévia. */
export async function confirmarImportacao(_: Previa, dados: FormData): Promise<Previa> {
  const admin = await exigirAdmin();
  let id: string;
  try {
    const { nome, hash, plano } = await lerArquivo(dados);
    if (hash !== dados.get("hash")) return { erro: "O arquivo mudou depois da prévia. Analise de novo." };
    ({ importacaoId: id } = await executarImportacao(db, plano, { nome, hash }, { usuarioId: admin.id, ip: await ipDaRequisicao() }));
  } catch (erro) {
    if (erro instanceof ErroPlanilha || erro instanceof ErroImportacao) return { erro: erro.message };
    throw erro;
  }
  revalidatePath("/bens");
  revalidatePath("/admin/importar");
  redirect(`/admin/importar/${id}`);
}
