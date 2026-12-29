"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import type { BdOuTransacao } from "@/db/conexao";
import {
  bemNumeros,
  bens,
  categorias,
  computadores,
  computadorMonitores,
  fotosBem,
  locais,
  movimentacoes,
  origens,
  setores,
} from "@/db/schema";
import { prepararUploadFoto, REGEX_CHAVE, removerArquivos } from "@/lib/armazenamento";
import { registrarAuditoria } from "@/lib/auditoria";
import { exigirAdmin, exigirEditor, ipDaRequisicao } from "@/lib/auth";
import {
  esquemaBem,
  esquemaLote,
  esquemaMovimentacao,
  gravarResposta,
  MAX_FOTOS,
  rotuloConservacao,
  rotuloMonitor,
  rotuloStatus,
  type DadosBem,
  type DadosLote,
} from "@/lib/bens";
import { excluirBem } from "@/lib/excluir";
import { primeiroErro, type EstadoForm } from "@/lib/formularios";
import { aplicarLote, ErroLote } from "@/lib/lote";
import { ligarMonitor, resolverMonitores } from "@/lib/monitores";
import { comParametros, destinoDepoisDeSalvar, lerVoltar } from "@/lib/voltar";

export type ResultadoSalvar = {
  erro?: string;
};

/** Gera os destinos de envio para `quantidade` fotos novas. */
export async function prepararFotos(quantidade: number) {
  await exigirEditor();
  const n = Math.min(Math.max(Math.trunc(quantidade) || 0, 0), MAX_FOTOS);
  return Promise.all(Array.from({ length: n }, () => prepararUploadFoto()));
}

function fotosValidas(fotos: { chave: string; chaveMiniatura: string }[]) {
  return fotos.every(
    (f) =>
      REGEX_CHAVE.test(f.chave) &&
      !f.chave.endsWith("-mini.jpg") &&
      f.chaveMiniatura === f.chave.replace(/\.jpg$/, "-mini.jpg"),
  );
}

async function nomeDe(tabela: typeof locais | typeof setores | typeof categorias, id: string | null) {
  if (!id) return null;
  const [l] = await db.select({ nome: tabela.nome, ativo: tabela.ativo }).from(tabela).where(eq(tabela.id, id));
  return l ?? null;
}

/**
 * Cria (id = null) ou atualiza um bem e redireciona para a ficha dele (que guarda o
 * caminho de volta para a lista), ou para a aba de Pendências de onde se veio (`voltar`). Dado faltando ou em
 * conflito (número repetido, fora do padrão, monitor não cadastrado…) não impede salvar:
 * aparece nas pendências, calculadas a partir do que foi gravado.
 */
export async function salvarBem(id: string | null, dados: DadosBem, voltarPara?: string): Promise<ResultadoSalvar> {
  const voltar = lerVoltar(voltarPara);
  const usuario = await exigirEditor();
  const ip = await ipDaRequisicao();

  const r = esquemaBem.safeParse(dados);
  if (!r.success) return { erro: primeiroErro(r.error) };
  const b = r.data;
  if (!fotosValidas(b.fotos)) return { erro: "Foto inválida. Tente enviar de novo." };
  if (id !== null && !z.uuid().safeParse(id).success) return { erro: "Bem não encontrado." };

  // Números: principal + secundários, sem repetir.
  const numeros = [...new Set([b.numeroPrincipal, ...b.numerosSecundarios].filter((n): n is string => !!n))];
  const [categoria] = b.categoriaId
    ? await db.select({ nome: categorias.nome, tipo: categorias.tipo }).from(categorias).where(eq(categorias.id, b.categoriaId))
    : [];
  if (b.categoriaId && !categoria) return { erro: "A categoria escolhida não existe." };
  const [origem] = await db.select({ nome: origens.nome, ativo: origens.ativo }).from(origens).where(eq(origens.id, b.origemId));
  if (!origem || (id === null && !origem.ativo)) return { erro: "A origem escolhida não existe mais ou foi desativada." };
  const ehMonitor = categoria?.tipo === "monitor";
  // Quem informa o monitor já disse que tem; quem diz que não tem não fica com monitor ligado.
  const resposta = b.computador?.temMonitor ?? null;
  const semCadastro = resposta === "mesmo" || resposta === "sem";
  const pc =
    categoria?.tipo === "computador" && b.computador
      ? {
          ...b.computador,
          ...gravarResposta(resposta === null && b.computador.monitores.length ? true : resposta),
          monitores: resposta === false || semCadastro ? [] : [...new Set(b.computador.monitores)],
        }
      : null;
  const dadosPc = pc && { nomeRede: pc.nomeRede, licenca: pc.licenca, guiche: pc.guiche, temMonitor: pc.temMonitor, monitorMesmoPatrimonio: pc.monitorMesmoPatrimonio, monitorSemPatrimonio: pc.monitorSemPatrimonio };

  const semPatrimonio = b.semPatrimonio && !b.numeroPrincipal;

  const valoresBem = {
    descricao: b.descricao,
    categoriaId: b.categoriaId,
    marca: b.marca,
    modelo: b.modelo,
    semPatrimonio,
    numSerie: b.numSerie,
    origemId: b.origemId,
    conservacao: b.conservacao,
    status: b.status,
    observacao: b.observacao,
    atualizadoPor: usuario.id,
  };
  const linhasNumeros = (bemId: string) =>
    numeros.map((numero) => ({
      bemId,
      numero,
      tipo: (numero === b.numeroPrincipal ? "principal" : "secundario") as "principal" | "secundario",
    }));

  // Retrato legível do bem, para a auditoria.
  const retrato = (onde?: { local: string | null; setor: string | null }) => ({
    Patrimônio: b.numeroPrincipal,
    "Sem patrimônio": semPatrimonio ? "Sim" : null,
    "Outros números": numeros.filter((n) => n !== b.numeroPrincipal),
    Descrição: b.descricao,
    Categoria: categoria?.nome ?? null,
    Marca: b.marca,
    Modelo: b.modelo,
    "Nº de série": b.numSerie,
    Origem: origem.nome,
    Conservação: rotuloConservacao(b.conservacao),
    Status: rotuloStatus(b.status).rotulo,
    Observação: b.observacao,
    ...(onde ? { Local: onde.local, Setor: onde.setor } : {}),
    ...(pc
      ? {
          "Nome na rede": pc.nomeRede,
          Licença: pc.licenca,
          Guichê: pc.guiche,
          "Tem monitor secundário": rotuloMonitor(pc),
          Monitores: pc.monitores,
        }
      : {}),
  });

  /** Liga o monitor recém-gravado e registra no histórico de cada computador. */
  const ligar = async (tx: BdOuTransacao, monitorId: string) => {
    if (!ehMonitor) return;
    const pcs = await ligarMonitor(tx, monitorId, numeros, b.monitorDe);
    if (!pcs.length) return;
    const [m] = await tx.select({ codigo: bens.codigo }).from(bens).where(eq(bens.id, monitorId));
    await registrarAuditoria(
      tx,
      ...pcs.map((pcId) => ({
        usuarioId: usuario.id,
        entidade: "bem",
        entidadeId: pcId,
        acao: "editar",
        antes: { "Monitor ligado": null },
        depois: { "Monitor ligado": b.numeroPrincipal ?? m.codigo },
        ip,
      })),
    );
  };

  // ---------------------------------------------------------------- cadastro
  if (id === null) {
    const local = await nomeDe(locais, b.localId);
    const setor = await nomeDe(setores, b.setorId);
    if ((b.localId && !local?.ativo) || (b.setorId && !setor?.ativo)) {
      return { erro: "O local ou setor escolhido não existe mais ou foi desativado." };
    }
    const novoId = await db.transaction(async (tx) => {
      const [novo] = await tx
        .insert(bens)
        .values({ ...valoresBem, localId: b.localId, setorId: b.setorId, criadoPor: usuario.id })
        .returning({ id: bens.id, codigo: bens.codigo });
      if (numeros.length) await tx.insert(bemNumeros).values(linhasNumeros(novo.id));
      if (pc && dadosPc) {
        await tx.insert(computadores).values({ bemId: novo.id, ...dadosPc });
        const vinculos = await resolverMonitores(tx, pc.monitores);
        if (vinculos.length) await tx.insert(computadorMonitores).values(vinculos.map((v) => ({ computadorId: novo.id, ...v })));
      }
      await ligar(tx, novo.id);
      if (b.fotos.length) {
        await tx.insert(fotosBem).values(b.fotos.map((f) => ({ ...f, bemId: novo.id, criadoPor: usuario.id })));
      }
      await registrarAuditoria(tx, {
        usuarioId: usuario.id,
        entidade: "bem",
        entidadeId: novo.id,
        acao: "criar",
        depois: { Código: novo.codigo, ...retrato({ local: local?.nome ?? null, setor: setor?.nome ?? null }), Fotos: b.fotos.length },
        ip,
      });
      return novo.id;
    });
    revalidatePath("/", "layout");
    redirect(destinoDepoisDeSalvar(novoId, "criado", voltar));
  }

  // ---------------------------------------------------------------- edição
  const [atual] = await db
    .select({
      id: bens.id,
      descricao: bens.descricao,
      categoria: categorias.nome,
      marca: bens.marca,
      modelo: bens.modelo,
      semPatrimonio: bens.semPatrimonio,
      numSerie: bens.numSerie,
      origem: origens.nome,
      conservacao: bens.conservacao,
      status: bens.status,
      observacao: bens.observacao,
    })
    .from(bens)
    .innerJoin(origens, eq(origens.id, bens.origemId))
    .leftJoin(categorias, eq(categorias.id, bens.categoriaId))
    .where(eq(bens.id, id));
  if (!atual) return { erro: "Bem não encontrado." };

  const [numerosAtuais, pcAtual, linksAtuais, fotosAtuais] = await Promise.all([
    db.select({ numero: bemNumeros.numero, tipo: bemNumeros.tipo }).from(bemNumeros).where(eq(bemNumeros.bemId, id)),
    db.select().from(computadores).where(eq(computadores.bemId, id)),
    db
      .select({ monitorId: computadorMonitores.monitorId, valorOriginal: computadorMonitores.valorOriginal })
      .from(computadorMonitores)
      .where(eq(computadorMonitores.computadorId, id)),
    db
      .select({ id: fotosBem.id, chave: fotosBem.chave, chaveMiniatura: fotosBem.chaveMiniatura })
      .from(fotosBem)
      .where(eq(fotosBem.bemId, id)),
  ]);
  const principalAntes = numerosAtuais.find((n) => n.tipo === "principal")?.numero ?? null;
  const outrosAntes = numerosAtuais.filter((n) => n.tipo === "secundario").map((n) => n.numero);
  const monitoresAntes = await Promise.all(
    linksAtuais.map(async (l) => {
      if (!l.monitorId) return l.valorOriginal ?? "";
      const [m] = await db
        .select({ codigo: bens.codigo, numero: bemNumeros.numero })
        .from(bens)
        .leftJoin(bemNumeros, and(eq(bemNumeros.bemId, bens.id), eq(bemNumeros.tipo, "principal")))
        .where(eq(bens.id, l.monitorId));
      return m?.numero ?? m?.codigo ?? "";
    }),
  );

  const antes: Record<string, unknown> = {
    Patrimônio: principalAntes,
    "Sem patrimônio": atual.semPatrimonio ? "Sim" : null,
    "Outros números": outrosAntes,
    Descrição: atual.descricao,
    Categoria: atual.categoria,
    Marca: atual.marca,
    Modelo: atual.modelo,
    "Nº de série": atual.numSerie,
    Origem: atual.origem,
    Conservação: rotuloConservacao(atual.conservacao),
    Status: rotuloStatus(atual.status).rotulo,
    Observação: atual.observacao,
    ...(pcAtual[0]
      ? {
          "Nome na rede": pcAtual[0].nomeRede,
          Licença: pcAtual[0].licenca,
          Guichê: pcAtual[0].guiche,
          "Tem monitor secundário": rotuloMonitor(pcAtual[0]),
          Monitores: monitoresAntes,
        }
      : {}),
  };
  // Nessas respostas os monitores já cadastrados à parte continuam ligados.
  if (pc && semCadastro) pc.monitores = monitoresAntes.filter((_, i) => linksAtuais[i].monitorId);
  const depois: Record<string, unknown> = retrato();

  const igual = (x: unknown, y: unknown) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
  const mudancasAntes: Record<string, unknown> = {};
  const mudancasDepois: Record<string, unknown> = {};
  for (const campo of new Set([...Object.keys(antes), ...Object.keys(depois)])) {
    if (!igual(antes[campo], depois[campo])) {
      mudancasAntes[campo] = antes[campo] ?? null;
      mudancasDepois[campo] = depois[campo] ?? null;
    }
  }

  const chavesMantidas = new Set(b.fotos.map((f) => f.chave));
  const chavesAtuais = new Set(fotosAtuais.map((f) => f.chave));
  const fotosRemovidas = fotosAtuais.filter((f) => !chavesMantidas.has(f.chave));
  const fotosNovas = b.fotos.filter((f) => !chavesAtuais.has(f.chave));
  if (fotosRemovidas.length || fotosNovas.length) {
    mudancasAntes.Fotos = fotosAtuais.length;
    mudancasDepois.Fotos = b.fotos.length;
  }
  if (!Object.keys(mudancasDepois).length) redirect(destinoDepoisDeSalvar(id, null, voltar));

  await db.transaction(async (tx) => {
    await tx.update(bens).set(valoresBem).where(eq(bens.id, id));

    if ("Patrimônio" in mudancasDepois || "Outros números" in mudancasDepois) {
      await tx.delete(bemNumeros).where(eq(bemNumeros.bemId, id));
      if (numeros.length) await tx.insert(bemNumeros).values(linhasNumeros(id));
    }

    if (pc && dadosPc) {
      await tx
        .insert(computadores)
        .values({ bemId: id, ...dadosPc })
        .onConflictDoUpdate({ target: computadores.bemId, set: dadosPc });
      if ("Monitores" in mudancasDepois) {
        const ligados = linksAtuais.flatMap((l) => (l.monitorId ? [l.monitorId] : []));
        const vinculos = await resolverMonitores(tx, pc.monitores, ligados);
        await tx.delete(computadorMonitores).where(eq(computadorMonitores.computadorId, id));
        if (vinculos.length) await tx.insert(computadorMonitores).values(vinculos.map((v) => ({ computadorId: id, ...v })));
      }
    } else if (pcAtual[0]) {
      // Deixou de ser computador: os dados de computador saem junto.
      await tx.delete(computadores).where(eq(computadores.bemId, id));
    }
    await ligar(tx, id);

    if (fotosRemovidas.length) {
      await tx.delete(fotosBem).where(and(eq(fotosBem.bemId, id), inArray(fotosBem.id, fotosRemovidas.map((f) => f.id))));
    }
    if (fotosNovas.length) {
      await tx.insert(fotosBem).values(fotosNovas.map((f) => ({ ...f, bemId: id, criadoPor: usuario.id })));
    }

    await registrarAuditoria(tx, {
      usuarioId: usuario.id,
      entidade: "bem",
      entidadeId: id,
      acao: "editar",
      antes: mudancasAntes,
      depois: mudancasDepois,
      ip,
    });
  });

  await removerArquivos(fotosRemovidas.flatMap((f) => [f.chave, f.chaveMiniatura]));
  revalidatePath("/", "layout");
  redirect(destinoDepoisDeSalvar(id, "editado", voltar));
}

/** Muda local e/ou setor de um bem, registrando quem, quando, de onde, para onde e o motivo. */
export async function moverBem(id: string, voltar: string | undefined, _: EstadoForm, dados: FormData): Promise<EstadoForm> {
  const usuario = await exigirEditor();
  if (!z.uuid().safeParse(id).success) return { erro: "Bem não encontrado." };
  const r = esquemaMovimentacao.safeParse(Object.fromEntries(dados));
  if (!r.success) return { erro: primeiroErro(r.error) };
  const { localId, setorId, motivo } = r.data;

  const [atual] = await db.select({ localId: bens.localId, setorId: bens.setorId }).from(bens).where(eq(bens.id, id));
  if (!atual) return { erro: "Bem não encontrado." };
  if (atual.localId === localId && atual.setorId === setorId) {
    return { erro: "Escolha um local ou setor diferente do atual." };
  }
  const [deLocal, paraLocal, deSetor, paraSetor] = await Promise.all([
    nomeDe(locais, atual.localId),
    nomeDe(locais, localId),
    nomeDe(setores, atual.setorId),
    nomeDe(setores, setorId),
  ]);
  if ((localId && localId !== atual.localId && !paraLocal?.ativo) || (setorId && setorId !== atual.setorId && !paraSetor?.ativo)) {
    return { erro: "O local ou setor escolhido não existe mais ou foi desativado." };
  }

  const ip = await ipDaRequisicao();
  await db.transaction(async (tx) => {
    await tx.update(bens).set({ localId, setorId, atualizadoPor: usuario.id }).where(eq(bens.id, id));
    await tx.insert(movimentacoes).values({
      bemId: id,
      usuarioId: usuario.id,
      deLocalId: atual.localId,
      paraLocalId: localId,
      deSetorId: atual.setorId,
      paraSetorId: setorId,
      motivo,
    });
    await registrarAuditoria(tx, {
      usuarioId: usuario.id,
      entidade: "bem",
      entidadeId: id,
      acao: "mover",
      antes: { Local: deLocal?.nome ?? null, Setor: deSetor?.nome ?? null },
      depois: { Local: paraLocal?.nome ?? null, Setor: paraSetor?.nome ?? null, Motivo: motivo },
      ip,
    });
  });
  revalidatePath("/", "layout");
  redirect(destinoDepoisDeSalvar(id, "movido", lerVoltar(voltar)));
}

/** Apaga de vez um bem cadastrado por engano e volta para a lista de onde se veio. */
export async function excluir(id: string, voltar: string | undefined, _: EstadoForm, dados: FormData): Promise<EstadoForm> {
  const usuario = await exigirAdmin();
  if (!z.uuid().safeParse(id).success) return { erro: "Bem não encontrado." };
  const motivo = z.string().trim().min(3, "Informe o motivo.").max(500, "Motivo muito longo.").safeParse(dados.get("motivo") ?? "");
  if (!motivo.success) return { erro: primeiroErro(motivo.error) };
  const r = await excluirBem(db, id, motivo.data, { usuarioId: usuario.id, ip: await ipDaRequisicao() });
  if (!r) return { erro: "Este bem já não existe." };
  await removerArquivos(r.arquivos);
  revalidatePath("/", "layout");
  redirect(comParametros(lerVoltar(voltar) ?? "/bens", { excluido: r.codigo }));
}

/** Preenche local, setor, conservação, monitor e/ou "sem patrimônio" de vários bens de uma vez. */
export async function preencherEmLote(dados: DadosLote): Promise<EstadoForm> {
  const usuario = await exigirEditor();
  const r = esquemaLote.safeParse(dados);
  if (!r.success) return { erro: primeiroErro(r.error) };
  const { ids, ...mudancas } = r.data;
  let resultado;
  try {
    resultado = await aplicarLote(db, ids, mudancas, { usuarioId: usuario.id, ip: await ipDaRequisicao() });
  } catch (erro) {
    if (erro instanceof ErroLote) return { erro: erro.message };
    throw erro;
  }
  revalidatePath("/", "layout");
  const { alterados, iguais } = resultado;
  const bensTxt = (n: number) => (n === 1 ? "1 bem" : `${n} bens`);
  return {
    sucesso: `${bensTxt(alterados)} ${alterados === 1 ? "preenchido" : "preenchidos"}.${
      iguais ? ` ${bensTxt(iguais)} ${iguais === 1 ? "ficou" : "ficaram"} como ${iguais === 1 ? "estava" : "estavam"}.` : ""
    }`,
  };
}
