// Leitura, gravação e troca dos modelos de configuração no banco.
import { createHash } from "node:crypto";
import { asc, eq, sql } from "drizzle-orm";
import type { Bd, BdOuTransacao } from "@/db/conexao";
import { aparencia, bens, formatosNumero, modelosConfiguracao, origens } from "@/db/schema";
import { APARENCIA_PADRAO, tipoDaLogo } from "./aparencia";
import { registrarAuditoria } from "./auditoria";
import { compararModelos, ErroModelo, esquemaModelo, NOME_ANTERIOR, nomeLivre, type Modelo } from "./modelos";
import { lerRegras } from "./regras-bd";

export const MAXIMO_DE_MODELOS = 50;

type Autor = { usuarioId: string; ip: string | null };
const mesmoNome = (nome: string) => eq(sql`lower(${modelosConfiguracao.nome})`, nome.toLowerCase());

/** A configuração em uso agora, no formato de modelo. */
export async function lerConfiguracaoAtual(bd: BdOuTransacao): Promise<Modelo> {
  const [[a], regras] = await Promise.all([bd.select().from(aparencia).where(eq(aparencia.id, 1)), lerRegras(bd)]);
  const { nomeSistema, unidade, instituicao, instituicaoDescricao, orgaoSuperior, orgaoSuperiorDescricao, corPrincipal, corRodape, corDestaque } =
    a ?? APARENCIA_PADRAO;
  return {
    aparencia: {
      nomeSistema,
      unidade,
      instituicao,
      instituicaoDescricao,
      orgaoSuperior,
      orgaoSuperiorDescricao,
      corPrincipal,
      corRodape,
      corDestaque,
      logo: a?.logo ?? null,
    },
    origens: regras.origens.map(({ nome, cobraSerie, padrao, ativo }) => ({ nome, cobraSerie, padrao, ativo })),
    formatos: regras.formatos.map(({ nome, prefixo, tamanhoMin, tamanhoMax, aceitaLetras, sufixo, origemId }) => ({
      nome,
      prefixo,
      tamanhoMin,
      tamanhoMax,
      aceitaLetras,
      sufixo,
      origem: regras.origens.find((o) => o.id === origemId)?.nome ?? null,
    })),
  };
}

export async function listarModelos(bd: BdOuTransacao) {
  const linhas = await bd
    .select({ id: modelosConfiguracao.id, nome: modelosConfiguracao.nome, dados: modelosConfiguracao.dados, atualizadoEm: modelosConfiguracao.atualizadoEm })
    .from(modelosConfiguracao)
    .orderBy(asc(sql`lower(${modelosConfiguracao.nome})`));
  return linhas.map(({ dados, ...m }) => ({ ...m, modelo: esquemaModelo.parse(dados) }));
}

export async function lerModelo(bd: BdOuTransacao, id: string) {
  const [m] = await bd
    .select({ id: modelosConfiguracao.id, nome: modelosConfiguracao.nome, dados: modelosConfiguracao.dados })
    .from(modelosConfiguracao)
    .where(eq(modelosConfiguracao.id, id));
  return m ? { id: m.id, nome: m.nome, modelo: esquemaModelo.parse(m.dados) } : null;
}

/** Nomes das origens que algum bem usa. */
export async function origensEmUso(bd: BdOuTransacao) {
  const linhas = await bd.selectDistinct({ nome: origens.nome }).from(bens).innerJoin(origens, eq(origens.id, bens.origemId));
  return new Set(linhas.map((l) => l.nome));
}

/** Guarda um modelo novo. Com `renomear`, um nome repetido ganha "(2)"; sem, dá erro. */
export async function guardarModelo(bd: Bd, nome: string, modelo: Modelo, autor: Autor, opcoes: { renomear: boolean; acao: "criar" | "importar" }) {
  return bd.transaction(async (tx) => {
    const usados = (await tx.select({ nome: modelosConfiguracao.nome }).from(modelosConfiguracao)).map((m) => m.nome);
    if (usados.length >= MAXIMO_DE_MODELOS) throw new ErroModelo(`Já há ${MAXIMO_DE_MODELOS} modelos guardados. Remova algum antes.`);
    const livre = nomeLivre(nome, usados);
    if (livre !== nome && !opcoes.renomear) {
      throw new ErroModelo(nome.toLowerCase() === NOME_ANTERIOR.toLowerCase() ? "Este nome é usado pelo sistema. Escolha outro." : `Já existe um modelo "${nome}". Escolha outro nome.`);
    }
    const [novo] = await tx.insert(modelosConfiguracao).values({ nome: livre, dados: modelo, criadoPor: autor.usuarioId }).returning({ id: modelosConfiguracao.id });
    await registrarAuditoria(tx, { ...autor, entidade: "modelo", entidadeId: novo.id, acao: opcoes.acao, depois: { Nome: livre } });
    return { id: novo.id, nome: livre };
  });
}

export async function removerModeloDoBanco(bd: Bd, id: string, autor: Autor) {
  return bd.transaction(async (tx) => {
    const [m] = await tx.delete(modelosConfiguracao).where(eq(modelosConfiguracao.id, id)).returning({ nome: modelosConfiguracao.nome });
    if (!m) return null;
    await registrarAuditoria(tx, { ...autor, entidade: "modelo", entidadeId: id, acao: "excluir", antes: { Nome: m.nome } });
    return m.nome;
  });
}

/**
 * Troca a configuração em uso pela do modelo, tudo ou nada. Nenhum bem é alterado: origem que
 * não está no modelo é removida ou, se algum bem a usa, só desativada. A configuração de antes
 * fica guardada como "Configuração anterior".
 */
export async function usarModelo(bd: Bd, id: string, autor: Autor) {
  return bd.transaction(async (tx) => {
    // Segura as origens: ninguém cadastra bem nem mexe nelas no meio da troca.
    await tx.select({ id: origens.id }).from(origens).for("update");
    const escolhido = await lerModelo(tx, id);
    if (!escolhido) return null;
    const { nome, modelo } = escolhido;
    const atual = await lerConfiguracaoAtual(tx);
    const uso = await origensEmUso(tx);
    const mudancas = compararModelos(atual, modelo, (o) => uso.has(o));
    if (!mudancas.length) return { nome, mudou: false };

    const [guardada] = await tx.select({ id: modelosConfiguracao.id }).from(modelosConfiguracao).where(mesmoNome(NOME_ANTERIOR));
    if (guardada) await tx.update(modelosConfiguracao).set({ dados: atual, criadoPor: autor.usuarioId }).where(eq(modelosConfiguracao.id, guardada.id));
    else await tx.insert(modelosConfiguracao).values({ nome: NOME_ANTERIOR, dados: atual, criadoPor: autor.usuarioId });

    const { logo, ...textosECores } = modelo.aparencia;
    const bytes = logo === null ? null : Buffer.from(logo, "base64");
    const visual = {
      ...textosECores,
      logo,
      logoTipo: bytes && tipoDaLogo(bytes),
      logoVersao: bytes && createHash("sha256").update(bytes).digest("hex").slice(0, 12),
      atualizadoPor: autor.usuarioId,
    };
    await tx
      .insert(aparencia)
      .values({ id: 1, ...visual, codigoFonte: APARENCIA_PADRAO.codigoFonte })
      .onConflictDoUpdate({ target: aparencia.id, set: { ...visual, atualizadoEm: new Date() } });

    // Os formatos apontam para as origens: saem antes e voltam depois.
    await tx.delete(formatosNumero);
    const cadastradas = await tx.select({ id: origens.id, nome: origens.nome }).from(origens);
    const idPorNome = new Map(cadastradas.map((o) => [o.nome.toLowerCase(), o.id]));
    // Só pode haver uma padrão por vez.
    await tx.update(origens).set({ padrao: false }).where(eq(origens.padrao, true));
    for (const o of modelo.origens) {
      const existente = idPorNome.get(o.nome.toLowerCase());
      if (existente) await tx.update(origens).set(o).where(eq(origens.id, existente));
      else {
        const [nova] = await tx.insert(origens).values(o).returning({ id: origens.id });
        idPorNome.set(o.nome.toLowerCase(), nova.id);
      }
    }
    const noModelo = new Set(modelo.origens.map((o) => o.nome.toLowerCase()));
    for (const o of cadastradas) {
      if (noModelo.has(o.nome.toLowerCase())) continue;
      if (uso.has(o.nome)) await tx.update(origens).set({ ativo: false }).where(eq(origens.id, o.id));
      else await tx.delete(origens).where(eq(origens.id, o.id));
    }
    if (modelo.formatos.length) {
      await tx
        .insert(formatosNumero)
        .values(modelo.formatos.map(({ origem, ...f }) => ({ ...f, origemId: origem === null ? null : idPorNome.get(origem.toLowerCase())! })));
    }
    await registrarAuditoria(tx, {
      ...autor,
      entidade: "modelo",
      entidadeId: id,
      acao: "usar",
      depois: { Modelo: nome, Mudanças: mudancas.map((m) => `${m.grupo}: ${m.texto}`) },
    });
    return { nome, mudou: true };
  });
}
