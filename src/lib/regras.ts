// Regras que cada instituição define no Admin: de quem pode ser um bem (origens) e como são
// os números de patrimônio (formatos). Aqui só há contas sobre esses cadastros, sem
// dependências de servidor: roda no navegador, no servidor, nos scripts e nos testes.
import { z } from "zod";

export type Origem = {
  id: string;
  nome: string;
  /** Computador e monitor desta origem precisam de número de série. */
  cobraSerie: boolean;
  /** A que já vem escolhida. */
  padrao: boolean;
  ativo: boolean;
};

/** Um número segue o formato quando é prefixo + miolo (do tamanho dito) + sufixo. */
export type FormatoNumero = {
  id: string;
  nome: string;
  prefixo: string;
  tamanhoMin: number;
  tamanhoMax: number;
  /** false = o miolo só tem dígitos. */
  aceitaLetras: boolean;
  sufixo: string;
  /** null = vale para qualquer origem. */
  origemId: string | null;
};

export type Regras = { origens: Origem[]; formatos: FormatoNumero[] };

/** Só cobra série se a origem do bem pedir. */
export const cobraSerie = (origens: Origem[], origemId: string) => origens.find((o) => o.id === origemId)?.cobraSerie ?? true;

export const origemPadrao = (origens: Origem[]) => origens.find((o) => o.padrao) ?? origens[0];

/** O que há entre o prefixo e o sufixo, ou null se o número não tem a cara do formato. */
function miolo(numero: string, f: FormatoNumero): string | null {
  const n = numero.toLowerCase();
  if (n.length < f.prefixo.length + f.sufixo.length) return null;
  if (!n.startsWith(f.prefixo.toLowerCase()) || !n.endsWith(f.sufixo.toLowerCase())) return null;
  const m = numero.slice(f.prefixo.length, numero.length - f.sufixo.length);
  return (f.aceitaLetras ? /^[a-z\d.-]*$/i : /^\d*$/).test(m) ? m : null;
}

export function segueFormato(numero: string, f: FormatoNumero) {
  const m = miolo(numero, f);
  return m !== null && m.length >= f.tamanhoMin && m.length <= f.tamanhoMax;
}

/**
 * Quando o formato tem prefixo e tamanho certo, e o número só tem um zero a mais ou a menos
 * depois do prefixo, o número que provavelmente se quis digitar. Só uma sugestão: nada é
 * corrigido sem alguém confirmar.
 */
export function sugerirNumero(numero: string, formatos: FormatoNumero[]): string | null {
  if (formatos.some((f) => segueFormato(numero, f))) return null;
  for (const f of formatos) {
    if (!f.prefixo || f.aceitaLetras || f.tamanhoMin !== f.tamanhoMax) continue;
    const m = miolo(numero, f);
    if (m?.length === f.tamanhoMin + 1 && m.startsWith("0")) return f.prefixo + m.slice(1) + f.sufixo;
    if (m && m.length === f.tamanhoMin - 1) return `${f.prefixo}0${m}${f.sufixo}`;
  }
  return null;
}

export type Conferencia = {
  ok: boolean;
  /** Nome do formato que o número segue. */
  formato: string | null;
  /** Fora do padrão por causa do tamanho: "tem 15 dígitos (o padrão tem 14)". */
  detalhe: string | null;
  sugestao: string | null;
};

export function conferirNumero(numero: string, origemId: string, formatos: FormatoNumero[]): Conferencia {
  const valem = formatos.filter((f) => f.origemId === null || f.origemId === origemId);
  const seguido = valem.find((f) => segueFormato(numero, f));
  if (seguido || !valem.length) return { ok: true, formato: seguido?.nome ?? null, detalhe: null, sugestao: null };

  // Começa como um dos formatos, mas tem o tamanho errado.
  const quase = valem
    .filter((f) => f.prefixo && miolo(numero, f) !== null)
    .sort((a, b) => b.prefixo.length - a.prefixo.length)[0];
  let detalhe: string | null = null;
  if (quase) {
    const fixo = quase.prefixo.length + quase.sufixo.length;
    const [min, max] = [fixo + quase.tamanhoMin, fixo + quase.tamanhoMax];
    detalhe = `tem ${numero.length} ${/^\d+$/.test(numero) ? "dígitos" : "caracteres"} (o padrão tem ${min === max ? min : `de ${min} a ${max}`})`;
  }
  return { ok: false, formato: null, detalhe, sugestao: sugerirNumero(numero, valem) };
}

type Desenho = Omit<FormatoNumero, "id" | "nome" | "origemId">;

/** "77 + 12 dígitos", "5 a 7 dígitos", "6 dígitos + /S". */
export function descreverFormato(f: Desenho) {
  const quantos = f.tamanhoMin === f.tamanhoMax ? `${f.tamanhoMin}` : `${f.tamanhoMin} a ${f.tamanhoMax}`;
  const um = f.tamanhoMax === 1;
  const oque = f.aceitaLetras ? (um ? "letra ou dígito" : "letras ou dígitos") : um ? "dígito" : "dígitos";
  return [f.prefixo, `${quantos} ${oque}`, f.sufixo].filter(Boolean).join(" + ");
}

/** Um número inventado que segue o formato, para mostrar como fica. */
export function exemploDeNumero(f: Desenho) {
  const m = f.aceitaLetras ? "A1B2C3D4E5".repeat(4).slice(0, f.tamanhoMin) : "1".padStart(f.tamanhoMin, "0");
  return f.prefixo + m + f.sufixo;
}

const MAX_NUMERO = 40;
const pedaco = (rotulo: string) =>
  z
    .string()
    .trim()
    .max(20, `${rotulo} muito longo.`)
    .refine((v) => !/\s/.test(v), `${rotulo} não pode ter espaço.`);
const tamanho = z.coerce
  .number("Informe quantos caracteres.")
  .int("A quantidade precisa ser um número inteiro.")
  .min(1, "A quantidade precisa ser pelo menos 1.")
  .max(MAX_NUMERO, `No máximo ${MAX_NUMERO} caracteres.`);

/** Campos de um formato mais o que diz a origem: o id dela na tela, o nome no arquivo de modelo. */
export const esquemaFormatoCom = <T extends z.ZodRawShape>(origem: T) =>
  z
    .object({
      nome: z.string().trim().min(1, "Informe o nome do formato.").max(60, "Nome muito longo."),
      prefixo: pedaco("Começo"),
      tamanhoMin: tamanho,
      tamanhoMax: tamanho,
      aceitaLetras: z.boolean(),
      sufixo: pedaco("Final"),
    })
    .superRefine((f, ctx) => {
      if (f.tamanhoMax < f.tamanhoMin) ctx.addIssue("O máximo não pode ser menor que o mínimo.");
      else if (f.prefixo.length + f.tamanhoMax + f.sufixo.length > MAX_NUMERO) ctx.addIssue(`O número inteiro pode ter no máximo ${MAX_NUMERO} caracteres.`);
    })
    .and(z.object(origem));

export const esquemaFormato = esquemaFormatoCom({
  origemId: z
    .string()
    .transform((v) => v || null)
    .pipe(z.uuid("Origem inválida.").nullable()),
});
