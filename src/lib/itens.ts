import { z } from "zod";
import type { EstadoItem } from "@/db/schema";

export const ESTADOS: { valor: EstadoItem; rotulo: string; cor: "verde" | "azul" | "cinza" | "vermelho" }[] = [
  { valor: "novo", rotulo: "Novo", cor: "verde" },
  { valor: "bom", rotulo: "Bom", cor: "azul" },
  { valor: "regular", rotulo: "Regular", cor: "cinza" },
  { valor: "ruim", rotulo: "Ruim", cor: "vermelho" },
  { valor: "inservivel", rotulo: "Inservível", cor: "vermelho" },
];

export const rotuloEstado = (estado: EstadoItem) =>
  ESTADOS.find((e) => e.valor === estado)?.rotulo ?? estado;

export const MAX_FOTOS = 8;

const textoOpcional = (max: number, rotulo: string) =>
  z
    .string()
    .trim()
    .max(max, `${rotulo} muito longo.`)
    .transform((v) => v || null);

export const esquemaItem = z.object({
  numPatrimonio: z
    .string()
    .trim()
    .min(1, "Informe o número de patrimônio.")
    .max(60, "Número de patrimônio muito longo."),
  numSerie: textoOpcional(120, "Número de série"),
  descricao: z.string().trim().min(1, "Informe a descrição do item.").max(200, "Descrição muito longa."),
  categoria: textoOpcional(60, "Categoria"),
  estado: z.enum(["novo", "bom", "regular", "ruim", "inservivel"], "Escolha o estado do item."),
  observacao: textoOpcional(2000, "Observação"),
  salaId: z.uuid("Escolha o setor e a sala."),
  fotos: z
    .array(z.object({ chave: z.string(), chaveMiniatura: z.string() }))
    .max(MAX_FOTOS, `No máximo ${MAX_FOTOS} fotos por item.`),
});

export type DadosItem = z.input<typeof esquemaItem>;

/** Campos comparados no histórico, com o nome que aparece para o usuário. */
export const CAMPOS_HISTORICO = {
  numPatrimonio: "Patrimônio",
  numSerie: "Nº de série",
  descricao: "Descrição",
  categoria: "Categoria",
  estado: "Estado",
  observacao: "Observação",
} as const;

const formatoData = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
export const formatarData = (d: Date) => formatoData.format(d);
