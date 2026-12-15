import { z } from "zod";

/** Estado devolvido pelas Server Actions usadas com useActionState. */
export type EstadoForm = { erro?: string; sucesso?: string };

export const estadoInicial: EstadoForm = {};

export const esquemaLogin = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,40}$/, "Login: 3 a 40 caracteres, só letras, números, ponto, _ ou -.");

export const esquemaSenha = z
  .string()
  .min(8, "A senha precisa ter pelo menos 8 caracteres.")
  .max(200, "Senha longa demais.");

export const esquemaNome = (rotulo: string, max = 120) =>
  z
    .string()
    .trim()
    .min(1, `Informe ${rotulo}.`)
    .max(max, `${rotulo[0].toUpperCase()}${rotulo.slice(1)} muito longo.`);

/** Primeira mensagem de erro de um parse do zod. */
export function primeiroErro(erro: z.ZodError) {
  return erro.issues[0]?.message ?? "Dados inválidos.";
}

/** Violação de índice único do Postgres (código 23505), direto ou embrulhada pelo Drizzle. */
export function ehViolacaoUnica(erro: unknown): boolean {
  let atual: unknown = erro;
  for (let i = 0; i < 3 && atual; i++) {
    if (typeof atual === "object" && atual !== null && "code" in atual) {
      if ((atual as { code?: string }).code === "23505") return true;
    }
    atual = (atual as { cause?: unknown }).cause;
  }
  return false;
}
