import { count, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Cartao, cx, Input, Select, Selo, Titulo } from "@/components/ui";
import { db } from "@/db";
import { bens, categorias, locais, origens, setores } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth";
import { TIPOS_CATEGORIA } from "@/lib/bens";
import { alternarCadastro, criarCadastro, mudarSerieDaOrigem, mudarTipoCategoria, renomearCadastro, tornarOrigemPadrao } from "./actions";
import { ehTipoCadastro, TIPOS_CADASTRO, type TipoCadastro } from "./tipos";

export const metadata: Metadata = { title: "Cadastros" };

const COLUNA_DO_BEM = { setores: bens.setorId, locais: bens.localId, categorias: bens.categoriaId, origens: bens.origemId };
const FILTRO_DA_LISTA = { setores: "setor", locais: "local", categorias: "categoria", origens: "origem" };

export default async function PaginaCadastros({ searchParams }: PageProps<"/admin/cadastros">) {
  await exigirAdmin();
  const { tipo: t } = await searchParams;
  const tipo: TipoCadastro = ehTipoCadastro(t) ? t : "locais";
  const tabela = { setores, locais, categorias, origens }[tipo];
  const info = TIPOS_CADASTRO[tipo];

  const linhas = (
    await db
      .select({ id: tabela.id, nome: tabela.nome, ativo: tabela.ativo, totalBens: count(bens.id) })
      .from(tabela)
      .leftJoin(bens, eq(COLUNA_DO_BEM[tipo], tabela.id))
      .groupBy(tabela.id)
  ).sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }));

  const maior = Math.max(1, ...linhas.map((l) => l.totalBens));

  const tipoDaCategoria = new Map(
    tipo === "categorias"
      ? (await db.select({ id: categorias.id, tipo: categorias.tipo }).from(categorias)).map((c) => [c.id, c.tipo] as const)
      : [],
  );

  const regrasDaOrigem = new Map(
    tipo === "origens"
      ? (await db.select({ id: origens.id, padrao: origens.padrao, cobraSerie: origens.cobraSerie }).from(origens)).map((o) => [o.id, o] as const)
      : [],
  );

  return (
    <>
      <Titulo descricao={info.dica}>{info.titulo}</Titulo>

      <nav className="mb-3 flex gap-0.5 rounded-lg border border-slate-200 bg-superficie p-0.5 text-sm font-medium lg:hidden" aria-label="Tipo de cadastro">
        {(Object.keys(TIPOS_CADASTRO) as TipoCadastro[]).map((k) => (
          <Link
            key={k}
            href={`/admin/cadastros?tipo=${k}`}
            className={cx("flex-1 rounded-md px-1.5 py-1.5 text-center", k === tipo ? "bg-slate-100 text-slate-900" : "text-slate-600")}
          >
            {TIPOS_CADASTRO[k].titulo}
          </Link>
        ))}
      </nav>

      <Cartao className="p-0">
        <FormAcao action={criarCadastro.bind(null, tipo)} limparAoConcluir className="px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <label htmlFor="novo" className="w-full shrink-0 text-sm font-semibold text-slate-900 sm:mr-2 sm:w-auto">
              {info.feminino ? "Nova" : "Novo"} {info.singular}
            </label>
            <Input id="novo" name="nome" placeholder={info.exemplo} maxLength={80} required className="min-w-0 flex-1" />
            <BotaoEnviar className="shrink-0">Adicionar</BotaoEnviar>
          </div>
        </FormAcao>
        <ul className="text-sm">
          {linhas.length === 0 && <li className="border-t border-slate-200 px-4 py-6 text-center text-slate-600">Nada cadastrado ainda.</li>}
          {linhas.map((l) => (
            <li key={l.id} className="border-t border-slate-200 px-4 sm:px-5">
              <details>
                <summary className="flex cursor-pointer list-none items-center gap-2 py-2.5 select-none">
                  <span className={l.ativo ? "font-medium text-slate-900" : "text-slate-600 line-through"}>{l.nome}</span>
                  {(tipoDaCategoria.get(l.id) ?? "geral") !== "geral" && (
                    <Selo cor="azul">{tipoDaCategoria.get(l.id) === "computador" ? "Computador" : "Monitor"}</Selo>
                  )}
                  {regrasDaOrigem.get(l.id)?.padrao && <Selo cor="azul">Padrão</Selo>}
                  {regrasDaOrigem.get(l.id)?.cobraSerie === false && <Selo>Não cobra série</Selo>}
                  {!l.ativo && <Selo cor="vermelho">Inativ{info.feminino ? "a" : "o"}</Selo>}
                  <Link href={`/bens?${FILTRO_DA_LISTA[tipo]}=${l.id}`} className="ml-auto flex shrink-0 items-center gap-4 hover:text-slate-900 hover:underline">
                    <span aria-hidden className="hidden h-[3px] w-40 bg-slate-200 sm:block">
                      <span className="block h-full bg-blue-700" style={{ width: `${(l.totalBens / maior) * 100}%` }} />
                    </span>
                    <span className="min-w-16 text-right tabular-nums">
                      {l.totalBens.toLocaleString("pt-BR")} {l.totalBens === 1 ? "bem" : "bens"}
                    </span>
                  </Link>
                  <span className="ml-2 text-blue-700">Editar</span>
                </summary>
                <div className="mt-1 flex flex-col gap-3 pb-3 sm:flex-row sm:items-start">
                  <FormAcao action={renomearCadastro.bind(null, tipo, l.id)} className="flex-1">
                    <div className="flex gap-2">
                      <Input name="nome" defaultValue={l.nome} maxLength={80} required aria-label="Nome" />
                      <BotaoEnviar variante="secundario" className="shrink-0">
                        Renomear
                      </BotaoEnviar>
                    </div>
                  </FormAcao>
                  {regrasDaOrigem.get(l.id)?.padrao === false && l.ativo && (
                    <FormAcao action={tornarOrigemPadrao.bind(null, l.id)}>
                      <BotaoEnviar variante="secundario" className="w-full">
                        Usar como padrão
                      </BotaoEnviar>
                    </FormAcao>
                  )}
                  {!regrasDaOrigem.get(l.id)?.padrao && (
                    <FormAcao action={alternarCadastro.bind(null, tipo, l.id)}>
                      <BotaoEnviar variante={l.ativo ? "perigo" : "secundario"} className="w-full">
                        {l.ativo ? "Desativar" : "Reativar"}
                      </BotaoEnviar>
                    </FormAcao>
                  )}
                </div>
                {regrasDaOrigem.has(l.id) && (
                  <FormAcao action={mudarSerieDaOrigem.bind(null, l.id)} className="pb-3">
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Select name="cobraSerie" defaultValue={regrasDaOrigem.get(l.id)!.cobraSerie ? "sim" : "nao"} aria-label="Número de série">
                        <option value="sim">Computador e monitor precisam de nº de série</option>
                        <option value="nao">Não cobrar nº de série</option>
                      </Select>
                      <BotaoEnviar variante="secundario" className="shrink-0">
                        Mudar regra
                      </BotaoEnviar>
                    </div>
                  </FormAcao>
                )}
                {tipoDaCategoria.has(l.id) && (
                  <FormAcao action={mudarTipoCategoria.bind(null, l.id)} className="pb-3">
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Select name="tipoCategoria" defaultValue={tipoDaCategoria.get(l.id)} aria-label="Tipo da categoria">
                        {TIPOS_CATEGORIA.map((t) => (
                          <option key={t.valor} value={t.valor}>
                            {t.rotulo}
                          </option>
                        ))}
                      </Select>
                      <BotaoEnviar variante="secundario" className="shrink-0">
                        Mudar tipo
                      </BotaoEnviar>
                    </div>
                  </FormAcao>
                )}
              </details>
            </li>
          ))}
        </ul>
      </Cartao>
    </>
  );
}
