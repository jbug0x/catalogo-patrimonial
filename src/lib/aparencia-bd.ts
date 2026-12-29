import "server-only";
import { eq } from "drizzle-orm";
import { connection } from "next/server";
import { cache } from "react";
import { db } from "@/db";
import { aparencia } from "@/db/schema";
import { APARENCIA_PADRAO, type Aparencia } from "./aparencia";

/** Aparência em uso, com a versão da logo (null = sem logo). Uma consulta por requisição. */
export const lerAparencia = cache(async (): Promise<Aparencia & { logo: string | null }> => {
  // O layout usa isto: sem o connection(), o build tentaria ler o banco, que não existe nele.
  await connection();
  const [a] = await db
    .select({
      nomeSistema: aparencia.nomeSistema,
      unidade: aparencia.unidade,
      instituicao: aparencia.instituicao,
      instituicaoDescricao: aparencia.instituicaoDescricao,
      orgaoSuperior: aparencia.orgaoSuperior,
      orgaoSuperiorDescricao: aparencia.orgaoSuperiorDescricao,
      corPrincipal: aparencia.corPrincipal,
      corRodape: aparencia.corRodape,
      corDestaque: aparencia.corDestaque,
      codigoFonte: aparencia.codigoFonte,
      logo: aparencia.logoVersao,
    })
    .from(aparencia)
    .where(eq(aparencia.id, 1));
  return a ?? { ...APARENCIA_PADRAO, logo: null };
});

// O ".png" é só para o endereço passar pelo proxy.ts sem login; o tipo real vai no cabeçalho.
export const enderecoDaLogo = (versao: string) => `/marca/logo-${versao}.png`;
