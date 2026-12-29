// Lê as origens e os formatos de número cadastrados.
import type { BdOuTransacao } from "@/db/conexao";
import { formatosNumero, origens } from "@/db/schema";
import type { Regras } from "./regras";

const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true });

/** Todas as origens, inclusive as desativadas (bens antigos ainda as usam): a padrão vem primeiro. */
export async function lerRegras(bd: BdOuTransacao): Promise<Regras> {
  const [o, f] = await Promise.all([
    bd
      .select({ id: origens.id, nome: origens.nome, cobraSerie: origens.cobraSerie, padrao: origens.padrao, ativo: origens.ativo })
      .from(origens),
    bd
      .select({
        id: formatosNumero.id,
        nome: formatosNumero.nome,
        prefixo: formatosNumero.prefixo,
        tamanhoMin: formatosNumero.tamanhoMin,
        tamanhoMax: formatosNumero.tamanhoMax,
        aceitaLetras: formatosNumero.aceitaLetras,
        sufixo: formatosNumero.sufixo,
        origemId: formatosNumero.origemId,
      })
      .from(formatosNumero),
  ]);
  return { origens: o.sort((a, b) => Number(b.padrao) - Number(a.padrao) || porNome(a, b)), formatos: f.sort(porNome) };
}
