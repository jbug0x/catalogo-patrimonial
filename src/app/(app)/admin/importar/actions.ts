"use server";

import { count } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { bens, categorias } from "@/db/schema";
import { exigirAdmin, ipDaRequisicao } from "@/lib/auth";
import { esquemaImportacao } from "@/lib/importacao/campos";
import { ErroImportacao, executarImportacao, hashDoArquivo, tabelasJaImportadas } from "@/lib/importacao/executar";
import {
  bensDoPlanoParaPendencias,
  existentesDe,
  planejarImportacao,
  type BemPlanejado,
  type PlanoImportacao,
} from "@/lib/importacao/planejar";
import { abrirPlanilha, ErroPlanilha } from "@/lib/importacao/planilha";
import { detectarTabelas, tabelaNaLinha, type TabelaDetectada } from "@/lib/importacao/tabelas";
import { detectarPendencias, type Pendencia } from "@/lib/pendencias";
import { bensParaPendencias } from "@/lib/pendencias-bd";
import { lerRegras } from "@/lib/regras-bd";

const TAMANHO_MAXIMO = 10 * 1024 * 1024;
const AMOSTRA_POR_TABELA = 5;

export type Erro = { erro: string };
export type ArquivoAberto = {
  hash: string;
  nome: string;
  abas: { aba: string; oculta: boolean; tabelas: TabelaDetectada[] }[];
  /** Tabelas deste arquivo importadas antes: id → data. */
  jaImportadas: Record<string, string>;
  bensNoBanco: number;
};
export type Previa = Pick<PlanoImportacao, "abas" | "jaExistentes" | "setores" | "locais" | "categorias"> & {
  total: number;
  semCategoria: number;
  amostra: (Pick<BemPlanejado, "ref" | "aba" | "linha" | "descricao" | "categoria" | "setor" | "local" | "numSerie"> & {
    numeros: string;
    nomeRede: string | null;
  })[];
  /** Observações iguais juntas, com as linhas em que aparecem. */
  observacoes: { texto: string; linhas: string[] }[];
  pendencias: Pendencia[];
};

/** Só os erros previstos viram mensagem; o resto (inclusive o redirect) segue adiante. */
async function comErros<T>(fazer: () => Promise<T>): Promise<T | Erro> {
  try {
    return await fazer();
  } catch (erro) {
    if (erro instanceof ErroPlanilha || erro instanceof ErroImportacao) return { erro: erro.message };
    throw erro;
  }
}

async function lerArquivo(dados: FormData) {
  const arquivo = dados.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) throw new ErroPlanilha("Escolha a planilha (.xlsx).");
  if (arquivo.size > TAMANHO_MAXIMO) throw new ErroPlanilha("Arquivo maior que 10 MB.");
  if (!/\.xlsx$/i.test(arquivo.name)) throw new ErroPlanilha("O arquivo precisa ser .xlsx.");
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  return { nome: arquivo.name.slice(0, 200), hash: hashDoArquivo(bytes), grades: await abrirPlanilha(bytes) };
}

/** Lê o arquivo e a configuração montada no painel; confere tudo de novo no servidor. */
async function planejar(dados: FormData) {
  const { nome, hash, grades } = await lerArquivo(dados);
  if (hash !== dados.get("hash")) throw new ErroPlanilha("O arquivo mudou depois de aberto. Escolha-o de novo.");
  let json: unknown = null;
  try {
    json = JSON.parse(String(dados.get("config")));
  } catch {
    // Cai na validação abaixo.
  }
  const config = esquemaImportacao.safeParse(json);
  if (!config.success) throw new ErroPlanilha(config.error.issues[0].message);
  const [atuais, cadastradas, regras] = await Promise.all([
    bensParaPendencias(db),
    db.select({ nome: categorias.nome, tipo: categorias.tipo }).from(categorias),
    lerRegras(db),
  ]);
  return { nome, hash, atuais, regras, plano: planejarImportacao(grades, config.data, regras, existentesDe(atuais, cadastradas)) };
}

/** Primeiro passo: que tabelas o arquivo tem e o que parece ser cada coluna. */
export async function abrirArquivo(dados: FormData): Promise<ArquivoAberto | Erro> {
  await exigirAdmin();
  return comErros(async () => {
    const { nome, hash, grades } = await lerArquivo(dados);
    const [feitas, [{ n }], { origens }] = await Promise.all([tabelasJaImportadas(db, hash), db.select({ n: count() }).from(bens), lerRegras(db)]);
    return {
      hash,
      nome,
      abas: grades.map((g) => ({ aba: g.aba, oculta: g.oculta, tabelas: detectarTabelas(g, origens) })),
      jaImportadas: Object.fromEntries([...feitas].map(([id, quando]) => [id, quando.toISOString()])),
      bensNoBanco: n,
    };
  });
}

/** Lê uma aba de novo: com os títulos na linha dita, ou (sem linha) pela detecção automática. */
export async function relerAba(dados: FormData): Promise<{ tabelas: TabelaDetectada[] } | Erro> {
  await exigirAdmin();
  return comErros(async () => {
    const [{ grades }, { origens }] = await Promise.all([lerArquivo(dados), lerRegras(db)]);
    const g = grades.find((x) => x.aba === dados.get("aba"));
    if (!g) throw new ErroPlanilha("Aba não encontrada no arquivo.");
    const texto = String(dados.get("linha") ?? "");
    if (!texto) return { tabelas: detectarTabelas(g, origens) };
    const tabela = /^[1-9]\d{0,6}$/.test(texto) ? tabelaNaLinha(g, Number(texto), origens) : null;
    if (!tabela) throw new ErroPlanilha(`Não há dados abaixo da linha ${texto} nesta aba.`);
    return { tabelas: [{ ...tabela, sugerida: true }] };
  });
}

/** O que seria importado com a configuração do painel, sem gravar nada. */
export async function preverImportacao(dados: FormData): Promise<Previa | Erro> {
  await exigirAdmin();
  return comErros(async () => {
    const { plano, atuais, regras } = await planejar(dados);
    const observacoes = new Map<string, string[]>();
    for (const b of plano.bens) {
      for (const o of b.observacoes) observacoes.set(o, [...(observacoes.get(o) ?? []), `${b.aba} ${b.linha}`]);
    }
    // Junto com o que já está no sistema, para achar número repetido entre os dois.
    const novos = new Set(plano.bens.map((b) => b.ref));
    const pendencias = detectarPendencias([...atuais, ...bensDoPlanoParaPendencias(plano)], regras).filter((p) =>
      p.bemIds.some((id) => novos.has(id)),
    );
    return {
      total: plano.bens.length,
      semCategoria: plano.bens.filter((b) => !b.categoria).length,
      abas: plano.abas,
      jaExistentes: plano.jaExistentes,
      setores: plano.setores,
      locais: plano.locais,
      categorias: plano.categorias,
      amostra: plano.abas.flatMap(({ aba }) =>
        plano.bens
          .filter((b) => b.aba === aba)
          .slice(0, AMOSTRA_POR_TABELA)
          .map((b) => ({
            ref: b.ref,
            aba: b.aba,
            linha: b.linha,
            descricao: b.descricao,
            categoria: b.categoria,
            setor: b.setor,
            local: b.local,
            numSerie: b.numSerie,
            numeros: b.numeros.map((n) => n.numero).join(" / "),
            nomeRede: b.computador?.nomeRede ?? null,
          })),
      ),
      observacoes: [...observacoes].map(([texto, linhas]) => ({ texto, linhas })),
      pendencias,
    };
  });
}

/** Grava a importação. Recebe o arquivo e a configuração de novo e refaz as contas. */
export async function confirmarImportacao(dados: FormData): Promise<Erro> {
  const admin = await exigirAdmin();
  const r = await comErros(async () => {
    const { nome, hash, plano } = await planejar(dados);
    return executarImportacao(db, plano, { nome, hash }, { usuarioId: admin.id, ip: await ipDaRequisicao() });
  });
  if ("erro" in r) return r;
  revalidatePath("/", "layout");
  redirect(`/admin/importar/${r.importacaoId}`);
}
