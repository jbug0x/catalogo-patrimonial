// Cria (ou zera) o banco de teste "<banco>_teste" no mesmo Postgres do DATABASE_URL e
// aplica as migrações. Sem DATABASE_URL, os testes de banco são pulados.
import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    urlBancoTeste: string | null;
  }
}

export function urlDoBancoDeTeste() {
  const base = process.env.DATABASE_URL;
  if (!base) return null;
  const url = new URL(base);
  const nome = url.pathname.replace(/^\//, "");
  url.pathname = `/${nome.endsWith("_teste") ? nome : `${nome}_teste`}`;
  return url.toString();
}

export default async function preparar(projeto: TestProject) {
  const urlTeste = urlDoBancoDeTeste();
  projeto.provide("urlBancoTeste", urlTeste);
  if (!urlTeste) return;
  const nomeTeste = new URL(urlTeste).pathname.slice(1);

  const admin = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  const existe = await admin`select 1 from pg_database where datname = ${nomeTeste}`;
  if (!existe.length) await admin.unsafe(`create database "${nomeTeste}"`);
  await admin.end();

  const conexao = postgres(urlTeste, { max: 1, onnotice: () => {} });
  await conexao.unsafe("drop schema if exists drizzle cascade; drop schema public cascade; create schema public;");
  await migrate(drizzle({ client: conexao }), { migrationsFolder: "./drizzle" });
  await conexao.end();
}
