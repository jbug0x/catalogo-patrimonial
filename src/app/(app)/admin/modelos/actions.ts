"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { exigirAdmin, ipDaRequisicao } from "@/lib/auth";
import { ehViolacaoUnica, primeiroErro, type EstadoForm } from "@/lib/formularios";
import { ErroModelo, esquemaNomeModelo, lerArquivo, TAMANHO_MAXIMO_ARQUIVO } from "@/lib/modelos";
import { guardarModelo, lerConfiguracaoAtual, removerModeloDoBanco, usarModelo } from "@/lib/modelos-bd";

/** Erros previstos viram mensagem; o resto segue adiante. */
async function comErros(fazer: () => Promise<EstadoForm>): Promise<EstadoForm> {
  try {
    return await fazer();
  } catch (erro) {
    if (erro instanceof ErroModelo) return { erro: erro.message };
    if (ehViolacaoUnica(erro)) return { erro: "Outra pessoa mexeu na configuração agora. Tente de novo." };
    throw erro;
  }
}

export async function salvarModeloAtual(_: EstadoForm, dados: FormData): Promise<EstadoForm> {
  const admin = await exigirAdmin();
  const nome = esquemaNomeModelo.safeParse(dados.get("nome"));
  if (!nome.success) return { erro: primeiroErro(nome.error) };
  const ip = await ipDaRequisicao();
  return comErros(async () => {
    const m = await guardarModelo(db, nome.data, await lerConfiguracaoAtual(db), { usuarioId: admin.id, ip }, { renomear: false, acao: "criar" });
    revalidatePath("/admin/modelos");
    return { sucesso: `Modelo "${m.nome}" salvo.` };
  });
}

/** Só guarda o modelo na lista: a configuração em uso não muda. */
export async function importarModelo(_: EstadoForm, dados: FormData): Promise<EstadoForm> {
  const admin = await exigirAdmin();
  const arquivo = dados.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) return { erro: "Escolha o arquivo .json do modelo." };
  if (arquivo.size > TAMANHO_MAXIMO_ARQUIVO) return { erro: "O arquivo passa de 1 MB. Um modelo é bem menor que isso." };
  const ip = await ipDaRequisicao();
  return comErros(async () => {
    const { nome, modelo } = lerArquivo(await arquivo.text());
    const m = await guardarModelo(db, nome, modelo, { usuarioId: admin.id, ip }, { renomear: true, acao: "importar" });
    revalidatePath("/admin/modelos");
    return { sucesso: `Modelo "${m.nome}" importado. Para usá-lo, abra-o na lista.` };
  });
}

export async function aplicarModelo(id: string): Promise<EstadoForm> {
  const admin = await exigirAdmin();
  if (!z.uuid().safeParse(id).success) return { erro: "Modelo não encontrado." };
  const ip = await ipDaRequisicao();
  return comErros(async () => {
    const r = await usarModelo(db, id, { usuarioId: admin.id, ip });
    if (!r) return { erro: "Modelo não encontrado. Ele pode ter sido removido." };
    if (!r.mudou) return { sucesso: "Nada mudou: esta já é a configuração em uso." };
    revalidatePath("/", "layout");
    // Na lista, para a tela não passar a oferecer a troca de volta no mesmo botão.
    redirect("/admin/modelos?usado=1");
  });
}

export async function removerModelo(id: string): Promise<EstadoForm> {
  const admin = await exigirAdmin();
  if (!z.uuid().safeParse(id).success) return { erro: "Modelo não encontrado." };
  const nome = await removerModeloDoBanco(db, id, { usuarioId: admin.id, ip: await ipDaRequisicao() });
  if (!nome) return { erro: "Modelo não encontrado." };
  revalidatePath("/admin/modelos");
  return { sucesso: `Modelo "${nome}" removido.` };
}
