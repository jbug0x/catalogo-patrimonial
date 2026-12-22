// Rótulos, cores e validação dos bens. Sem dependências de servidor.
import { z } from "zod";
import type { Conservacao, OrigemBem, StatusBem, TipoCategoria } from "@/db/schema";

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

export const TIPOS_CATEGORIA: { valor: TipoCategoria; rotulo: string }[] = [
  { valor: "geral", rotulo: "Geral" },
  { valor: "computador", rotulo: "Computador (nome na rede, licença, monitores)" },
  { valor: "monitor", rotulo: "Monitor (pode ser ligado a um computador)" },
];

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

/** "" = não informado (vira pendência). "mesmo" = tem, e ele usa o patrimônio do computador. */
const respostaMonitor = z
  .enum(["", "sim", "nao", "mesmo"])
  .transform((v) => (v === "mesmo" ? ("mesmo" as const) : v ? v === "sim" : null));

export const rotuloMonitor = (tem: boolean | null, mesmoPatrimonio = false) =>
  tem === null ? null : !tem ? "Não" : mesmoPatrimonio ? "Sim, com o mesmo patrimônio do computador" : "Sim";

export const esquemaBem = z.object({
  numeroPrincipal: textoOpcional(40, "Número de patrimônio"),
  /** O bem não tem número. Ignorado quando um número é informado. */
  semPatrimonio: z.boolean(),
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
      temMonitor: respostaMonitor,
      monitores: listaDeNumeros,
    })
    .nullable(),
  fotos: z
    .array(z.object({ chave: z.string(), chaveMiniatura: z.string() }))
    .max(MAX_FOTOS, `No máximo ${MAX_FOTOS} fotos por bem.`),
  /** Computador a que este monitor novo será ligado. */
  monitorDe: z.object({ computadorId: z.uuid(), vinculoId: z.uuid().nullable() }).nullable().optional(),
});

export type DadosBem = z.input<typeof esquemaBem>;

export const esquemaMovimentacao = z.object({
  localId: idOpcional,
  setorId: idOpcional,
  motivo: z.string().trim().min(3, "Informe o motivo da movimentação.").max(500, "Motivo muito longo."),
});

/** Limite de bens por preenchimento em lote. */
export const MAX_LOTE = 5000;

export const esquemaLote = z
  .object({
    ids: z.array(z.uuid("Bem inválido.")).min(1, "Selecione pelo menos um bem.").max(MAX_LOTE, "Bens demais de uma vez."),
    localId: idOpcional,
    setorId: idOpcional,
    conservacao: z
      .string()
      .transform((v) => v || null)
      .pipe(z.enum(["otimo", "bom", "regular", "ruim", "inservivel"]).nullable()),
    temMonitor: respostaMonitor,
    /** Marcar que não têm patrimônio (só vale para os que estão sem número). */
    semPatrimonio: z.boolean(),
    motivo: z.string().trim().max(500, "Motivo muito longo."),
    soVazios: z.boolean(),
  })
  .refine((l) => l.localId || l.setorId || l.conservacao || l.temMonitor !== null || l.semPatrimonio, "Escolha o que preencher.")
  .refine((l) => !(l.localId || l.setorId) || l.motivo.length >= 3, "Informe o motivo da movimentação.");

export type DadosLote = z.input<typeof esquemaLote>;

const formatoData = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
export const formatarData = (d: Date) => formatoData.format(d);
