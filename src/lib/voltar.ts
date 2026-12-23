// Quem abre um bem pela lista de Bens (com filtros) ou por uma aba de Pendências volta para
// o mesmo lugar. O caminho vem do endereço, então é remontado só com o que essas telas aceitam.
const PARAMETROS_DA_LISTA = ["q", "categoria", "local", "setor", "status", "origem", "conservacao", "pendentes", "pagina"];

const ehPendencias = (v: string) => v.startsWith("/pendencias");

/** O caminho de volta, se for da lista de Bens ou de Pendências; senão, undefined. */
export function lerVoltar(v: unknown): string | undefined {
  if (typeof v !== "string" || v.length > 1000) return undefined;
  if (/^\/pendencias\?tipo=[a-z_]+(&pagina=\d{1,5})?$/.test(v)) return v;
  const [caminho, query = ""] = v.split("?", 2);
  if (caminho !== "/bens") return undefined;
  const recebidos = new URLSearchParams(query);
  const aceitos = new URLSearchParams();
  for (const k of PARAMETROS_DA_LISTA) {
    const valor = recebidos.get(k);
    if (valor) aceitos.set(k, valor);
  }
  return aceitos.size ? `/bens?${aceitos}` : "/bens";
}

/** Nome da tela para onde se volta. */
export const nomeDoVoltar = (voltar: string | undefined) => (voltar && ehPendencias(voltar) ? "Pendências" : "Bens");

/** Acrescenta parâmetros a um caminho que já pode ter outros. */
export function comParametros(href: string, extra: Record<string, string>) {
  const q = new URLSearchParams(extra).toString();
  return q ? `${href}${href.includes("?") ? "&" : "?"}${q}` : href;
}

/** Acrescenta `voltar` ao link de um bem; sem ele, devolve o link como está. */
export const comVoltar = (href: string, voltar: string | undefined) => (voltar ? comParametros(href, { voltar }) : href);

/**
 * Para onde ir depois de salvar o bem `id` (ou desistir, com `salvo` null): a aba de
 * Pendências de onde se veio, ou a ficha do bem, que guarda o caminho de volta para a lista.
 */
export function destinoDepoisDeSalvar(id: string, salvo: "criado" | "editado" | "movido" | null, voltar: string | undefined) {
  if (voltar && ehPendencias(voltar)) return salvo ? comParametros(voltar, { salvo, bem: id }) : voltar;
  return comVoltar(salvo ? `/bens/${id}?salvo=${salvo}` : `/bens/${id}`, voltar);
}
