"use server";

import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import {
  bemNumeros,
  bens,
  categorias,
  computadores,
  computadorMonitores,
  fotosBem,
  locais,
  movimentacoes,
  setores,
} from "@/db/schema";
import { prepararUploadFoto, REGEX_CHAVE, removerArquivos } from "@/lib/armazenamento";
import { registrarAuditoria } from "@/lib/auditoria";
import { exigirEditor, ipDaRequisicao } from "@/lib/auth";
import {
  ehCategoriaComputador,
  esquemaBem,
  esquemaMovimentacao,
  MAX_FOTOS,
  rotuloConservacao,
  rotuloOrigem,
  rotuloStatus,
  type DadosBem,
} from "@/lib/bens";
import { bensComNumeros } from "@/lib/consultas-bens";
import { primeiroErro, type EstadoForm } from "@/lib/formularios";
import { classificarNumero } from "@/lib/patrimonio";

export type ResultadoSalvar = {
  erro?: string;
  /** Bem que já usa o número digitado. */
  bemExistente?: { id: string; rotulo: string };
  /** Números fora do padrão: a pessoa pode confirmar e salvar assim mesmo. */
  foraDoPadrao?: string[];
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

/** Resolve os números de monitor digitados para bens da categoria Monitores. */
async function resolverMonitores(numeros: string[]) {
  const ids: string[] = [];
  for (const numero of numeros) {
    const achados = await db
      .selectDistinct({ id: bens.id })
      .from(bemNumeros)
      .innerJoin(bens, eq(bens.id, bemNumeros.bemId))
      .innerJoin(categorias, eq(categorias.id, bens.categoriaId))
      .where(and(eq(bemNumeros.numero, numero), sql`sem_acento(lower(${categorias.nome})) = 'monitores'`));
    if (achados.length === 0) return { erro: `Nenhum monitor cadastrado com o número ${numero}.` };
    if (achados.length > 1) return { erro: `O número ${numero} está em mais de um monitor. Resolva a duplicidade antes.` };
    ids.push(achados[0].id);
  }
  return { ids: [...new Set(ids)] };
}

/** Cria (id = null) ou atualiza um bem. Em caso de sucesso, redireciona para a ficha dele. */
export async function salvarBem(id: string | null, dados: DadosBem): Promise<ResultadoSalvar> {
  const usuario = await exigirEditor();
  const ip = await ipDaRequisicao();

  const r = esquemaBem.safeParse(dados);
  if (!r.success) return { erro: primeiroErro(r.error) };
  const b = r.data;
  if (!fotosValidas(b.fotos)) return { erro: "Foto inválida. Tente enviar de novo." };
  if (id !== null && !z.uuid().safeParse(id).success) return { erro: "Bem não encontrado." };

  // Números: principal + secundários, sem repetir.
  const numeros = [...new Set([b.numeroPrincipal, ...b.numerosSecundarios].filter((n): n is string => !!n))];
  if (!b.numeroPrincipal && b.numerosSecundarios.length) {
    return { erro: "Informe o número principal antes dos outros números." };
  }
  const foraDoPadrao = numeros.filter((n) => classificarNumero(n, b.origem) === "fora_padrao");
  if (foraDoPadrao.length && !b.aceitarForaDoPadrao) {
    return {
      erro: `${foraDoPadrao.join(", ")} não segue nenhum formato aceito. Confira o número ou marque a opção para salvar assim mesmo (ficará nas pendências).`,
      foraDoPadrao,
    };
  }
  const repetido = (await bensComNumeros(numeros, id ?? undefined))[0];
  if (repetido) {
    return {
      erro: `O número ${repetido.numero} já está em outro bem.`,
      bemExistente: { id: repetido.id, rotulo: `${repetido.codigo} · ${repetido.descricao}` },
    };
  }

  const categoria = await nomeDe(categorias, b.categoriaId);
  if (b.categoriaId && !categoria) return { erro: "A categoria escolhida não existe." };
  const ehPc = ehCategoriaComputador(categoria?.nome);
  const monitores = ehPc && b.computador ? await resolverMonitores(b.computador.monitores) : { ids: [] };
  if ("erro" in monitores) return { erro: monitores.erro };

  const valoresBem = {
    descricao: b.descricao,
    categoriaId: b.categoriaId,
    marca: b.marca,
    modelo: b.modelo,
    numSerie: b.numSerie,
    origem: b.origem,
    conservacao: b.conservacao,
    status: b.status,
    observacao: b.observacao,
    atualizadoPor: usuario.id,
  };
  const linhasNumeros = (bemId: string) =>
    numeros.map((numero, i) => ({
      bemId,
      numero,
      tipo: (i === 0 ? "principal" : "secundario") as "principal" | "secundario",
      formato: classificarNumero(numero, b.origem),
    }));

  // Retrato legível do bem, para a auditoria.
  const retrato = (onde?: { local: string | null; setor: string | null }) => ({
    Números: numeros,
    Descrição: b.descricao,
    Categoria: categoria?.nome ?? null,
    Marca: b.marca,
    Modelo: b.modelo,
    "Nº de série": b.numSerie,
    Origem: rotuloOrigem(b.origem),
    Conservação: rotuloConservacao(b.conservacao),
    Status: rotuloStatus(b.status).rotulo,
    Observação: b.observacao,
    ...(onde ? { Local: onde.local, Setor: onde.setor } : {}),
    ...(ehPc && b.computador
      ? {
          "Nome na rede": b.computador.nomeRede,
          Licença: b.computador.licenca,
          Guichê: b.computador.guiche,
          Monitores: b.computador.monitores,
        }
      : {}),
  });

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
      if (ehPc && b.computador) {
        await tx.insert(computadores).values({
          bemId: novo.id,
          nomeRede: b.computador.nomeRede,
          licenca: b.computador.licenca,
          guiche: b.computador.guiche,
        });
        if (monitores.ids.length) {
          await tx.insert(computadorMonitores).values(monitores.ids.map((monitorId) => ({ computadorId: novo.id, monitorId })));
        }
      }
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
    revalidatePath("/bens");
    redirect(`/bens/${novoId}?salvo=criado`);
  }

  // ---------------------------------------------------------------- edição
  const [atual] = await db
    .select({
      id: bens.id,
      descricao: bens.descricao,
      categoria: categorias.nome,
      marca: bens.marca,
      modelo: bens.modelo,
      numSerie: bens.numSerie,
      origem: bens.origem,
      conservacao: bens.conservacao,
      status: bens.status,
      observacao: bens.observacao,
    })
    .from(bens)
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
  const numerosAntes = [
    ...numerosAtuais.filter((n) => n.tipo === "principal"),
    ...numerosAtuais.filter((n) => n.tipo === "secundario"),
  ].map((n) => n.numero);
  const monitoresAntes = await Promise.all(
    linksAtuais
      .filter((l) => l.monitorId)
      .map(async (l) => {
        const [n] = await db
          .select({ numero: bemNumeros.numero })
          .from(bemNumeros)
          .where(and(eq(bemNumeros.bemId, l.monitorId!), eq(bemNumeros.tipo, "principal")));
        return n?.numero ?? "?";
      }),
  );

  const antes: Record<string, unknown> = {
    Números: numerosAntes,
    Descrição: atual.descricao,
    Categoria: atual.categoria,
    Marca: atual.marca,
    Modelo: atual.modelo,
    "Nº de série": atual.numSerie,
    Origem: rotuloOrigem(atual.origem),
    Conservação: rotuloConservacao(atual.conservacao),
    Status: rotuloStatus(atual.status).rotulo,
    Observação: atual.observacao,
    ...(pcAtual[0]
      ? {
          "Nome na rede": pcAtual[0].nomeRede,
          Licença: pcAtual[0].licenca,
          Guichê: pcAtual[0].guiche,
          Monitores: monitoresAntes,
        }
      : {}),
  };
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
  if (!Object.keys(mudancasDepois).length) redirect(`/bens/${id}`);

  await db.transaction(async (tx) => {
    await tx.update(bens).set(valoresBem).where(eq(bens.id, id));

    if (!igual(numerosAntes, numeros)) {
      await tx.delete(bemNumeros).where(eq(bemNumeros.bemId, id));
      if (numeros.length) await tx.insert(bemNumeros).values(linhasNumeros(id));
    }

    if (ehPc && b.computador) {
      await tx
        .insert(computadores)
        .values({ bemId: id, nomeRede: b.computador.nomeRede, licenca: b.computador.licenca, guiche: b.computador.guiche })
        .onConflictDoUpdate({
          target: computadores.bemId,
          set: { nomeRede: b.computador.nomeRede, licenca: b.computador.licenca, guiche: b.computador.guiche },
        });
      const novos = monitores.ids;
      // Vínculos feitos trocam tudo; sem monitor digitado, o valor da planilha sem vínculo é mantido.
      await tx
        .delete(computadorMonitores)
        .where(
          and(
            eq(computadorMonitores.computadorId, id),
            novos.length ? undefined : isNotNull(computadorMonitores.monitorId),
          ),
        );
      if (novos.length) {
        await tx.insert(computadorMonitores).values(novos.map((monitorId) => ({ computadorId: id, monitorId })));
      }
    } else if (pcAtual[0]) {
      // Deixou de ser computador: os dados de computador saem junto.
      await tx.delete(computadores).where(eq(computadores.bemId, id));
    }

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
  revalidatePath("/bens");
  redirect(`/bens/${id}?salvo=editado`);
}

/** Muda local e/ou setor de um bem, registrando quem, quando, de onde, para onde e o motivo. */
export async function moverBem(id: string, _: EstadoForm, dados: FormData): Promise<EstadoForm> {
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
  revalidatePath("/bens");
  redirect(`/bens/${id}?salvo=movido`);
}
