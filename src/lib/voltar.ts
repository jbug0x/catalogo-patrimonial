// Quem abre um bem pela tela de Pendências volta para a mesma aba depois de salvar.
// O caminho vem do endereço, então só vale se for mesmo da tela de Pendências.
export function voltarParaPendencias(v: unknown): string | undefined {
  return typeof v === "string" && /^\/pendencias\?tipo=[a-z_]+(&pagina=\d{1,5})?$/.test(v) ? v : undefined;
}

/** Acrescenta `voltar` ao link de um bem; sem ele, devolve o link como está. */
export const comVoltar = (href: string, voltar: string | undefined) =>
  voltar ? `${href}${href.includes("?") ? "&" : "?"}voltar=${encodeURIComponent(voltar)}` : href;

/** Para onde ir depois de salvar o bem `id`. */
export const destinoDepoisDeSalvar = (id: string, salvo: "criado" | "editado" | "movido" | null, voltar: string | undefined) => {
  const base = voltar ?? `/bens/${id}`;
  if (!salvo) return base;
  return voltar ? `${base}&salvo=${salvo}&bem=${id}` : `${base}?salvo=${salvo}`;
};
