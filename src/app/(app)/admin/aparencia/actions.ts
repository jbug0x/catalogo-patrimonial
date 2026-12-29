"use server";

import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { aparencia } from "@/db/schema";
import { APARENCIA_PADRAO, esquemaAparencia, ROTULOS_APARENCIA, TAMANHO_MAXIMO_LOGO, tipoDaLogo, type Aparencia } from "@/lib/aparencia";
import { registrarAuditoria } from "@/lib/auditoria";
import { exigirAdmin, ipDaRequisicao } from "@/lib/auth";
import { primeiroErro, type EstadoForm } from "@/lib/formularios";

export async function salvarAparencia(_: EstadoForm, dados: FormData): Promise<EstadoForm> {
  const admin = await exigirAdmin();
  const lido = esquemaAparencia.safeParse(Object.fromEntries(dados));
  if (!lido.success) return { erro: primeiroErro(lido.error) };
  const nova = lido.data;

  // undefined = mantém a que está.
  let logo: { logo: string | null; logoTipo: string | null; logoVersao: string | null } | undefined;
  const arquivo = dados.get("logo");
  if (dados.get("removerLogo")) {
    logo = { logo: null, logoTipo: null, logoVersao: null };
  } else if (arquivo instanceof File && arquivo.size > 0) {
    if (arquivo.size > TAMANHO_MAXIMO_LOGO) return { erro: "A logo passa de 500 KB. Envie uma imagem menor." };
    const bytes = Buffer.from(await arquivo.arrayBuffer());
    const tipo = tipoDaLogo(bytes);
    if (!tipo) return { erro: "A logo precisa ser PNG, JPG ou WebP." };
    const versao = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
    logo = { logo: bytes.toString("base64"), logoTipo: tipo, logoVersao: versao };
  }

  const ip = await ipDaRequisicao();
  const mudou = await db.transaction(async (tx) => {
    const [atual] = await tx.select().from(aparencia).where(eq(aparencia.id, 1)).for("update");
    const de: Aparencia = atual ?? APARENCIA_PADRAO;
    const antes: Record<string, string> = {};
    const depois: Record<string, string> = {};
    for (const campo of Object.keys(ROTULOS_APARENCIA) as (keyof Aparencia)[]) {
      if (de[campo] === nova[campo]) continue;
      antes[ROTULOS_APARENCIA[campo]] = de[campo];
      depois[ROTULOS_APARENCIA[campo]] = nova[campo];
    }
    if (logo && logo.logoVersao !== (atual?.logoVersao ?? null)) {
      antes.Logo = atual?.logoVersao ? "com logo" : "sem logo";
      depois.Logo = logo.logoVersao ? "logo nova" : "sem logo";
    }
    if (!Object.keys(depois).length) return false;

    const valores = { ...nova, ...logo, atualizadoPor: admin.id };
    await tx
      .insert(aparencia)
      .values({ id: 1, ...valores })
      .onConflictDoUpdate({ target: aparencia.id, set: { ...valores, atualizadoEm: new Date() } });
    await registrarAuditoria(tx, { usuarioId: admin.id, entidade: "aparencia", acao: "editar", antes, depois, ip });
    return true;
  });
  if (!mudou) return { sucesso: "Nada mudou." };
  revalidatePath("/", "layout");
  return { sucesso: "Aparência salva. Já vale para todos." };
}
