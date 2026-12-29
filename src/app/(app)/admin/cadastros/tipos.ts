export const TIPOS_CADASTRO = {
  setores: { titulo: "Setores", singular: "setor", feminino: false, exemplo: "Ex.: JURÍDICO", dica: "Unidade responsável pelo bem." },
  locais: { titulo: "Locais", singular: "local", feminino: false, exemplo: "Ex.: 5º andar", dica: "Lugar físico onde o bem está." },
  categorias: { titulo: "Categorias", singular: "categoria", feminino: true, exemplo: "Ex.: Monitores", dica: "Agrupa os bens nos filtros e relatórios." },
  origens: { titulo: "Origens", singular: "origem", feminino: true, exemplo: "Ex.: Cedido pela prefeitura", dica: "De quem é o bem: da própria instituição, cedido por outra…" },
} as const;

export type TipoCadastro = keyof typeof TIPOS_CADASTRO;
export const ehTipoCadastro = (t: unknown): t is TipoCadastro => typeof t === "string" && t in TIPOS_CADASTRO;
