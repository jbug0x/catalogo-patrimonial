// Origens e formatos de uma instituição inventada, para os testes que não usam o banco.
import type { FormatoNumero, Regras } from "@/lib/regras";

export const PROPRIA = "00000000-0000-4000-8000-000000000001";
export const CEDIDA = "00000000-0000-4000-8000-000000000002";

const formato = (f: Partial<FormatoNumero> & Pick<FormatoNumero, "nome" | "tamanhoMin" | "tamanhoMax">): FormatoNumero => ({
  id: f.nome,
  prefixo: "",
  sufixo: "",
  aceitaLetras: false,
  origemId: null,
  ...f,
});

export const REGRAS: Regras = {
  origens: [
    { id: PROPRIA, nome: "Própria", cobraSerie: true, padrao: true, ativo: true },
    { id: CEDIDA, nome: "Cedidos (convênio)", cobraSerie: false, padrao: false, ativo: true },
  ],
  formatos: [
    formato({ nome: "Atual", prefixo: "77", tamanhoMin: 12, tamanhoMax: 12 }),
    formato({ nome: "Com /S", tamanhoMin: 6, tamanhoMax: 6, sufixo: "/S" }),
    formato({ nome: "Antigo", tamanhoMin: 5, tamanhoMax: 7 }),
    formato({ nome: "Do convênio", tamanhoMin: 4, tamanhoMax: 4, origemId: CEDIDA }),
  ],
};
