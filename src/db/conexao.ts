// Sem "server-only": também é usado pelos scripts (importação pela linha de comando) e testes.
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export function criarBd(url: string, max = 10) {
  const conexao = postgres(url, { max, onnotice: () => {} });
  return { bd: drizzle({ client: conexao, schema }), conexao };
}

export type Bd = ReturnType<typeof criarBd>["bd"];
/** Banco ou transação aberta: as funções de escrita aceitam os dois. */
export type BdOuTransacao = Bd | Parameters<Parameters<Bd["transaction"]>[0]>[0];
