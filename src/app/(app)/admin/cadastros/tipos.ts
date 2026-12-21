export const TIPOS_CADASTRO = {
  setores: { titulo: "Setores", singular: "setor", exemplo: "Ex.: JURÍDICO", dica: "Unidade responsável pelo bem." },
  locais: { titulo: "Locais", singular: "local", exemplo: "Ex.: 5º andar", dica: "Lugar físico onde o bem está." },
  categorias: { titulo: "Categorias", singular: "categoria", exemplo: "Ex.: Monitores", dica: "Agrupa os bens nos filtros e relatórios." },
} as const;

export type TipoCadastro = keyof typeof TIPOS_CADASTRO;
export const ehTipoCadastro = (t: unknown): t is TipoCadastro => typeof t === "string" && t in TIPOS_CADASTRO;
