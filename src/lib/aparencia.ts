// Nome, textos e cores que cada instituição escolhe em Admin > Aparência.
import { z } from "zod";
import { corSobre, escalaDeTons, escalaEscura } from "./cores";
import type { Tema } from "./tema";

/** Onde está o código desta versão. A licença (AGPL-3.0) pede que quem usa consiga chegar a ele. */
export const CODIGO_FONTE = "https://github.com/jbug0x/catalogo-patrimonial";

export type Aparencia = {
  nomeSistema: string;
  unidade: string;
  instituicao: string;
  instituicaoDescricao: string;
  orgaoSuperior: string;
  orgaoSuperiorDescricao: string;
  corPrincipal: string;
  corRodape: string;
  corDestaque: string;
  codigoFonte: string;
};

export const APARENCIA_PADRAO: Aparencia = {
  nomeSistema: "Controle de Patrimônio",
  unidade: "",
  instituicao: "",
  instituicaoDescricao: "",
  orgaoSuperior: "",
  orgaoSuperiorDescricao: "",
  corPrincipal: "#3f4fa3",
  corRodape: "#3b4252",
  corDestaque: "#e08a3c",
  codigoFonte: CODIGO_FONTE,
};

export const ROTULOS_APARENCIA: Record<keyof Aparencia, string> = {
  nomeSistema: "Nome do sistema",
  unidade: "Unidade ou setor",
  instituicao: "Instituição",
  instituicaoDescricao: "Nome completo da instituição",
  orgaoSuperior: "Órgão superior",
  orgaoSuperiorDescricao: "Complemento do órgão superior",
  corPrincipal: "Cor principal",
  corRodape: "Cor do rodapé",
  corDestaque: "Cor de destaque",
  codigoFonte: "Endereço do código-fonte",
};

const texto = (rotulo: string, max: number) => z.string().trim().max(max, `${rotulo}: use até ${max} caracteres.`);
const cor = (rotulo: string) =>
  z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^#[0-9a-f]{6}$/, `${rotulo}: use o formato #rrggbb.`);

export const esquemaAparencia = z.object({
  nomeSistema: texto(ROTULOS_APARENCIA.nomeSistema, 40).min(1, "Informe o nome do sistema."),
  unidade: texto(ROTULOS_APARENCIA.unidade, 30),
  instituicao: texto(ROTULOS_APARENCIA.instituicao, 40),
  instituicaoDescricao: texto(ROTULOS_APARENCIA.instituicaoDescricao, 100),
  orgaoSuperior: texto(ROTULOS_APARENCIA.orgaoSuperior, 60),
  orgaoSuperiorDescricao: texto(ROTULOS_APARENCIA.orgaoSuperiorDescricao, 60),
  corPrincipal: cor(ROTULOS_APARENCIA.corPrincipal),
  corRodape: cor(ROTULOS_APARENCIA.corRodape),
  corDestaque: cor(ROTULOS_APARENCIA.corDestaque),
  // Só http(s): vira link no rodapé.
  codigoFonte: z.url({ protocol: /^https?$/, error: "Endereço do código-fonte: use um link http:// ou https://." }).max(300),
}) satisfies z.ZodType<Aparencia>;

/** "Controle de Patrimônio TI": título da aba, da página inicial e do Excel. */
export const tituloDoSistema = (a: Pick<Aparencia, "nomeSistema" | "unidade">) => [a.nomeSistema, a.unidade].filter(Boolean).join(" ");

/** Variáveis que trocam a cor principal de `globals.css`. As telas continuam usando `blue-700` etc. */
export function variaveisCss(a: Pick<Aparencia, "corPrincipal">, tema: Tema): Record<`--${string}`, string> {
  const tons = tema === "escuro" ? escalaEscura(a.corPrincipal) : escalaDeTons(a.corPrincipal);
  return {
    ...Object.fromEntries(Object.entries(tons).map(([tom, hex]) => [`--color-blue-${tom}`, hex])),
    "--color-sobre": corSobre(tons[700]),
  };
}

export const TAMANHO_MAXIMO_LOGO = 500 * 1024;

/** Formato da imagem pelo conteúdo, não pelo nome. SVG fica de fora: pode carregar script. */
export function tipoDaLogo(bytes: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  const comeca = (assinatura: number[], em = 0) => assinatura.every((b, i) => bytes[em + i] === b);
  if (comeca([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (comeca([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (comeca([0x52, 0x49, 0x46, 0x46]) && comeca([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}
