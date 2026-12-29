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
      <Link href="/admin" className="mb-3 inline-block text-sm text-blue-700">
        ‹ Administração
      </Link>
      <Titulo descricao={info.dica}>Cadastros</Titulo>

      <nav className="mb-4 flex gap-1 rounded-lg bg-slate-100 p-1 text-sm font-medium" aria-label="Tipo de cadastro">
        {(Object.keys(TIPOS_CADASTRO) as TipoCadastro[]).map((k) => (
          <Link
            key={k}
            href={`/admin/cadastros?tipo=${k}`}
            className={cx("flex-1 rounded-md px-3 py-1.5 text-center", k === tipo ? "bg-white text-slate-900 shadow-sm" : "text-slate-600")}
          >
            {TIPOS_CADASTRO[k].titulo}
          </Link>
        ))}
      </nav>

      <Cartao className="mb-4">
        <FormAcao action={criarCadastro.bind(null, tipo)} limparAoConcluir>
          <label htmlFor="novo" className="mb-1.5 block text-sm font-medium text-slate-700">
            {info.feminino ? "Nova" : "Novo"} {info.singular}
          </label>
          <div className="flex gap-2">
            <Input id="novo" name="nome" placeholder={info.exemplo} maxLength={80} required />
            <BotaoEnviar className="shrink-0">Adicionar</BotaoEnviar>
          </div>
        </FormAcao>
      </Cartao>

      <Cartao className="p-0 sm:p-0">
        <ul className="divide-y divide-slate-100">
          {linhas.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-600">Nada cadastrado ainda.</li>}
          {linhas.map((l) => (
            <li key={l.id} className="px-4 py-2.5">
              <details>
                <summary className="flex cursor-pointer list-none items-center gap-2 select-none">
                  <span className={l.ativo ? "text-slate-900" : "text-slate-600 line-through"}>{l.nome}</span>
                  {(tipoDaCategoria.get(l.id) ?? "geral") !== "geral" && (
                    <Selo cor="azul">{tipoDaCategoria.get(l.id) === "computador" ? "Computador" : "Monitor"}</Selo>
                  )}
                  {regrasDaOrigem.get(l.id)?.padrao && <Selo cor="azul">Padrão</Selo>}
                  {regrasDaOrigem.get(l.id)?.cobraSerie === false && <Selo>Não cobra série</Selo>}
                  {!l.ativo && <Selo cor="vermelho">Inativ{info.feminino ? "a" : "o"}</Selo>}
                  <Link href={`/bens?${FILTRO_DA_LISTA[tipo]}=${l.id}`} className="ml-auto text-xs text-slate-600 hover:underline">
                    {l.totalBens} {l.totalBens === 1 ? "bem" : "bens"}
                  </Link>
                  <span className="text-sm text-blue-700">Editar</span>
                </summary>
                <div className="mt-3 flex flex-col gap-3 pb-1 sm:flex-row sm:items-start">
                  <FormAcao action={renomearCadastro.bind(null, tipo, l.id)} className="flex-1">
                    <div className="flex gap-2">
                      <Input name="nome" defaultValue={l.nome} maxLength={80} required aria-label="Nome" />
                      <BotaoEnviar variante="secundario" pequeno className="shrink-0">
                        Renomear
                      </BotaoEnviar>
                    </div>
                  </FormAcao>
                  {regrasDaOrigem.get(l.id)?.padrao === false && l.ativo && (
                    <FormAcao action={tornarOrigemPadrao.bind(null, l.id)}>
                      <BotaoEnviar variante="secundario" pequeno className="w-full">
                        Usar como padrão
                      </BotaoEnviar>
                    </FormAcao>
                  )}
                  {!regrasDaOrigem.get(l.id)?.padrao && (
                    <FormAcao action={alternarCadastro.bind(null, tipo, l.id)}>
                      <BotaoEnviar variante={l.ativo ? "perigo" : "secundario"} pequeno className="w-full">
                        {l.ativo ? "Desativar" : "Reativar"}
                      </BotaoEnviar>
                    </FormAcao>
                  )}
                </div>
                {regrasDaOrigem.has(l.id) && (
                  <FormAcao action={mudarSerieDaOrigem.bind(null, l.id)} className="pb-1">
                    <div className="flex gap-2">
                      <Select name="cobraSerie" defaultValue={regrasDaOrigem.get(l.id)!.cobraSerie ? "sim" : "nao"} aria-label="Número de série">
                        <option value="sim">Computador e monitor precisam de nº de série</option>
                        <option value="nao">Não cobrar nº de série</option>
                      </Select>
                      <BotaoEnviar variante="secundario" pequeno className="shrink-0">
                        Mudar regra
                      </BotaoEnviar>
                    </div>
                  </FormAcao>
                )}
                {tipoDaCategoria.has(l.id) && (
                  <FormAcao action={mudarTipoCategoria.bind(null, l.id)} className="pb-1">
                    <div className="flex gap-2">
                      <Select name="tipoCategoria" defaultValue={tipoDaCategoria.get(l.id)} aria-label="Tipo da categoria">
                        {TIPOS_CATEGORIA.map((t) => (
                          <option key={t.valor} value={t.valor}>
                            {t.rotulo}
                          </option>
                        ))}
                      </Select>
                      <BotaoEnviar variante="secundario" pequeno className="shrink-0">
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
