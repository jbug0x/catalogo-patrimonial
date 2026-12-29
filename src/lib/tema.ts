/** Escuro é o padrão; cada pessoa pode trocar no próprio navegador. */
export type Tema = "escuro" | "claro";
export const COOKIE_TEMA = "tema";
export const lerValorDoTema = (v: string | undefined): Tema => (v === "claro" ? "claro" : "escuro");
