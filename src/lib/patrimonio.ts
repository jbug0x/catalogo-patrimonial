// Regras dos números de patrimônio. Sem dependências de servidor: roda no navegador,
// no servidor, nos scripts e nos testes.
import type { FormatoNumero, OrigemBem } from "@/db/schema";

export const FORMATOS: Record<FormatoNumero, string> = {
  padrao: "Padrão (77 + 12 dígitos)",
  sufixo_s: "Com /S (ex.: 009903/S)",
  antigo: "Numeração antiga (5 a 7 dígitos)",
  sebrae: "Sebrae (4 dígitos)",
  fora_padrao: "Fora do padrão",
};

/** Sem acentos, minúsculas e espaços simples: para comparar textos digitados de jeitos diferentes. */
export function normalizarTexto(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** "SEM PATRIMÔNIO", "sem patrimonio", "Sem patrimônio." etc. */
export function ehSemPatrimonio(texto: string) {
  return /^sem patrimonio\.?$/.test(normalizarTexto(texto));
}

/**
 * Separa um campo com vários números ("77000000090009 / 9900002 / 77000000090010").
 * Só conta como separador a barra com espaço de pelo menos um lado: "009903/S" é um número só.
 */
export function separarNumeros(texto: string): string[] {
  return texto
    .split(/\s+\/\s*|\s*\/\s+/)
    .map((n) => n.trim())
    .filter(Boolean);
}

export function classificarNumero(numero: string, origem: OrigemBem): FormatoNumero {
  if (/^77\d{12}$/.test(numero)) return "padrao";
  // Começa com 77 e é comprido: é o padrão digitado com dígitos a mais ou a menos.
  if (/^77\d{6,}$/.test(numero)) return "fora_padrao";
  if (/^\d{6}\/S$/i.test(numero)) return "sufixo_s";
  if (origem === "sebrae" && /^\d{4}$/.test(numero)) return "sebrae";
  if (/^\d{5,7}$/.test(numero)) return "antigo";
  return "fora_padrao";
}

/**
 * Para números no formato 77 com um zero a mais ou a menos, o número que provavelmente
 * se quis digitar. Só uma sugestão: nada é corrigido sem alguém confirmar.
 */
export function sugerirNumeroPadrao(numero: string): string | null {
  if (/^770\d{12}$/.test(numero)) return `77${numero.slice(3)}`; // 15 dígitos
  if (/^77\d{11}$/.test(numero)) return `770${numero.slice(2)}`; // 13 dígitos
  return null;
}
