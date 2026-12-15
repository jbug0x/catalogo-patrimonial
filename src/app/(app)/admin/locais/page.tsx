import { asc, count, desc, eq, sql } from "drizzle-orm";
import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Cartao, Input, Selo, Titulo } from "@/components/ui";
import { db } from "@/db";
import { itens, salas, setores } from "@/db/schema";
import { exigirAdmin } from "@/lib/auth";
import {
  alternarSala,
  alternarSetor,
  criarSala,
  criarSetor,
  renomearSala,
  renomearSetor,
} from "./actions";

export const metadata: Metadata = { title: "Setores e salas" };

export default async function PaginaLocais() {
  await exigirAdmin();

  const [listaSetores, listaSalas] = await Promise.all([
    db
      .select({ id: setores.id, nome: setores.nome, ativo: setores.ativo })
      .from(setores)
      .orderBy(desc(setores.ativo), asc(sql`lower(${setores.nome})`)),
    db
      .select({
        id: salas.id,
        setorId: salas.setorId,
        nome: salas.nome,
        ativo: salas.ativo,
        totalItens: count(itens.id),
      })
      .from(salas)
      .leftJoin(itens, eq(itens.salaId, salas.id))
      .groupBy(salas.id)
      .orderBy(desc(salas.ativo), asc(sql`lower(${salas.nome})`)),
  ]);

  return (
    <>
      <Titulo descricao="Cadastre aqui onde os itens ficam. Na hora de patrimoniar, o operador só escolhe o setor e a sala.">
        Setores e salas
      </Titulo>

      <Cartao className="mb-4">
        <FormAcao action={criarSetor} limparAoConcluir>
          <label htmlFor="novo-setor" className="mb-1.5 block text-sm font-medium text-slate-700">
            Novo setor
          </label>
          <div className="flex gap-2">
            <Input id="novo-setor" name="nome" placeholder="Ex.: Financeiro" maxLength={80} required />
            <BotaoEnviar className="shrink-0">Adicionar</BotaoEnviar>
          </div>
        </FormAcao>
      </Cartao>

      {listaSetores.length === 0 && (
        <p className="py-8 text-center text-sm text-slate-500">
          Nenhum setor ainda. Comece adicionando o primeiro acima.
        </p>
      )}

      <div className="space-y-4">
        {listaSetores.map((setor) => {
          const salasDoSetor = listaSalas.filter((s) => s.setorId === setor.id);
          return (
            <Cartao key={setor.id} className={setor.ativo ? undefined : "bg-slate-50"}>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-slate-900">{setor.nome}</h2>
                {!setor.ativo && <Selo cor="vermelho">Inativo</Selo>}
                <span className="text-sm text-slate-500">
                  {salasDoSetor.length} {salasDoSetor.length === 1 ? "sala" : "salas"}
                </span>
              </div>

              <details className="group mt-2">
                <summary className="cursor-pointer text-sm font-medium text-blue-700 select-none">
                  Editar setor
                </summary>
                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start">
                  <FormAcao action={renomearSetor.bind(null, setor.id)} className="flex-1">
                    <div className="flex gap-2">
                      <Input name="nome" defaultValue={setor.nome} maxLength={80} required aria-label="Nome do setor" />
                      <BotaoEnviar variante="secundario" className="shrink-0">
                        Renomear
                      </BotaoEnviar>
                    </div>
                  </FormAcao>
                  <FormAcao action={alternarSetor.bind(null, setor.id)}>
                    <BotaoEnviar variante={setor.ativo ? "perigo" : "secundario"} className="w-full">
                      {setor.ativo ? "Desativar setor" : "Reativar setor"}
                    </BotaoEnviar>
                  </FormAcao>
                </div>
                {setor.ativo && (
                  <p className="mt-2 text-xs text-slate-500">
                    Desativar esconde o setor e as salas dele no cadastro de itens. Os itens que já estão lá não mudam.
                  </p>
                )}
              </details>

              <ul className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                {salasDoSetor.length === 0 && (
                  <li className="px-3 py-3 text-sm text-slate-500">Nenhuma sala neste setor.</li>
                )}
                {salasDoSetor.map((sala) => (
                  <li key={sala.id} className="px-3 py-2.5">
                    <details>
                      <summary className="flex cursor-pointer list-none items-center gap-2 select-none">
                        <span className={sala.ativo ? "text-slate-900" : "text-slate-500 line-through"}>
                          {sala.nome}
                        </span>
                        {!sala.ativo && <Selo cor="vermelho">Inativa</Selo>}
                        <span className="ml-auto text-xs text-slate-500">
                          {sala.totalItens} {sala.totalItens === 1 ? "item" : "itens"}
                        </span>
                        <span className="text-sm text-blue-700">Editar</span>
                      </summary>
                      <div className="mt-3 flex flex-col gap-3 pb-1 sm:flex-row sm:items-start">
                        <FormAcao action={renomearSala.bind(null, sala.id)} className="flex-1">
                          <div className="flex gap-2">
                            <Input name="nome" defaultValue={sala.nome} maxLength={80} required aria-label="Nome da sala" />
                            <BotaoEnviar variante="secundario" pequeno className="shrink-0">
                              Renomear
                            </BotaoEnviar>
                          </div>
                        </FormAcao>
                        <FormAcao action={alternarSala.bind(null, sala.id)}>
                          <BotaoEnviar variante={sala.ativo ? "perigo" : "secundario"} pequeno className="w-full">
                            {sala.ativo ? "Desativar sala" : "Reativar sala"}
                          </BotaoEnviar>
                        </FormAcao>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>

              {setor.ativo && (
                <FormAcao action={criarSala.bind(null, setor.id)} limparAoConcluir className="mt-3">
                  <div className="flex gap-2">
                    <Input
                      name="nome"
                      placeholder="Nova sala, ex.: 203"
                      maxLength={80}
                      required
                      aria-label={`Nova sala em ${setor.nome}`}
                    />
                    <BotaoEnviar variante="secundario" className="shrink-0">
                      Adicionar sala
                    </BotaoEnviar>
                  </div>
                </FormAcao>
              )}
            </Cartao>
          );
        })}
      </div>
    </>
  );
}
