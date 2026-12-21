// Rótulos, cores e validação dos bens. Sem dependências de servidor.
import { z } from "zod";
import type { Conservacao, OrigemBem, StatusBem } from "@/db/schema";

type Cor = "verde" | "azul" | "cinza" | "vermelho" | "amarelo";

export const STATUS: { valor: StatusBem; rotulo: string; cor: Cor }[] = [
  { valor: "ativo", rotulo: "Ativo", cor: "verde" },
  { valor: "em_manutencao", rotulo: "Em manutenção", cor: "amarelo" },
  { valor: "emprestado", rotulo: "Emprestado", cor: "azul" },
  { valor: "para_baixa", rotulo: "Para baixa", cor: "vermelho" },
  { valor: "baixado", rotulo: "Baixado", cor: "cinza" },
];

export const CONSERVACOES: { valor: Conservacao; rotulo: string }[] = [
  { valor: "otimo", rotulo: "Ótimo" },
  { valor: "bom", rotulo: "Bom" },
  { valor: "regular", rotulo: "Regular" },
  { valor: "ruim", rotulo: "Ruim" },
  { valor: "inservivel", rotulo: "Inservível" },
];

export const ORIGENS: { valor: OrigemBem; rotulo: string }[] = [
  { valor: "procon", rotulo: "Procon" },
  { valor: "sebrae", rotulo: "Sebrae (cedido)" },
  { valor: "outro", rotulo: "Outro" },
];

export const rotuloStatus = (s: StatusBem) => STATUS.find((x) => x.valor === s)!;
export const rotuloConservacao = (c: Conservacao | null) =>
  c ? (CONSERVACOES.find((x) => x.valor === c)?.rotulo ?? c) : null;
export const rotuloOrigem = (o: OrigemBem) => ORIGENS.find((x) => x.valor === o)?.rotulo ?? o;

export const MAX_FOTOS = 8;
export const ehCategoriaComputador = (nome: string | null | undefined) =>
  !!nome && nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() === "computadores";

const textoOpcional = (max: number, rotulo: string) =>
  z
    .string()
    .trim()
    .max(max, `${rotulo} muito longo.`)
    .transform((v) => v || null);

const idOpcional = z
  .string()
  .transform((v) => v || null)
  .pipe(z.uuid("Opção inválida.").nullable());

/** Lista de números, um por linha (ou separados por vírgula/barra com espaço). */
const listaDeNumeros = z
  .string()
  .transform((v) =>
    v
      .split(/[\n,;]|\s+\/\s+/)
      .map((n) => n.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.string().max(40, "Número muito longo.")).max(20, "Números demais."));

export const esquemaBem = z.object({
  numeroPrincipal: textoOpcional(40, "Número de patrimônio"),
  numerosSecundarios: listaDeNumeros,
  descricao: z.string().trim().min(1, "Informe a descrição do bem.").max(200, "Descrição muito longa."),
  categoriaId: idOpcional,
  marca: textoOpcional(80, "Marca"),
  modelo: textoOpcional(80, "Modelo"),
  numSerie: textoOpcional(120, "Número de série"),
  origem: z.enum(["procon", "sebrae", "outro"], "Escolha a origem."),
  conservacao: z
    .string()
    .transform((v) => v || null)
    .pipe(z.enum(["otimo", "bom", "regular", "ruim", "inservivel"]).nullable()),
  status: z.enum(["ativo", "em_manutencao", "emprestado", "para_baixa", "baixado"], "Escolha o status."),
  // Só no cadastro: depois, local e setor mudam pela movimentação (que pede o motivo).
  localId: idOpcional,
  setorId: idOpcional,
  observacao: textoOpcional(2000, "Observação"),
  computador: z
    .object({
      nomeRede: textoOpcional(60, "Nome na rede"),
      licenca: textoOpcional(200, "Licença"),
      guiche: textoOpcional(40, "Guichê"),
      monitores: listaDeNumeros,
    })
    .nullable(),
  fotos: z
    .array(z.object({ chave: z.string(), chaveMiniatura: z.string() }))
    .max(MAX_FOTOS, `No máximo ${MAX_FOTOS} fotos por bem.`),
  /** A pessoa viu o aviso de número fora do padrão e quer salvar assim mesmo. */
  aceitarForaDoPadrao: z.boolean().default(false),
});

export type DadosBem = z.input<typeof esquemaBem>;

export const esquemaMovimentacao = z.object({
  localId: idOpcional,
  setorId: idOpcional,
  motivo: z.string().trim().min(3, "Informe o motivo da movimentação.").max(500, "Motivo muito longo."),
});

const formatoData = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
export const formatarData = (d: Date) => formatoData.format(d);
