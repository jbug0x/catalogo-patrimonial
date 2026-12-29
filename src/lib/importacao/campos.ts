// Campos do sistema que uma coluna da planilha pode preencher, e a configuração que a
// pessoa monta no painel de importação. Sem dependências de servidor.
import { z } from "zod";
import { normalizarTexto } from "../patrimonio";

export const CAMPOS = [
  { valor: "patrimonio", rotulo: "Nº de patrimônio", nomes: ["patrimonio", "n patrimonio", "n de patrimonio", "n do patrimonio", "numero de patrimonio", "numero do patrimonio", "tombo", "tombamento", "plaqueta"] },
  { valor: "outrosNumeros", rotulo: "Outros números", nomes: ["outros numeros", "patrimonio antigo", "patrimonio anterior", "numero antigo"] },
  { valor: "descricao", rotulo: "Descrição", nomes: ["descricao", "descricao do bem", "item", "objeto", "bem", "equipamento", "material", "produto"] },
  { valor: "categoria", rotulo: "Categoria", nomes: ["categoria", "tipo", "grupo", "classe"] },
  { valor: "marca", rotulo: "Marca", nomes: ["marca", "fabricante"] },
  { valor: "modelo", rotulo: "Modelo", nomes: ["modelo"] },
  { valor: "numSerie", rotulo: "Nº de série", nomes: ["numero de serie", "n de serie", "n serie", "serie", "serial", "service tag"] },
  { valor: "setor", rotulo: "Setor", nomes: ["setor", "departamento", "lotacao", "gerencia"] },
  { valor: "local", rotulo: "Local (andar, sala)", nomes: ["localizacao", "local", "sala", "andar", "ambiente"] },
  { valor: "conservacao", rotulo: "Estado de conservação", nomes: ["estado de conservacao", "conservacao", "estado", "condicao"] },
  { valor: "status", rotulo: "Status", nomes: ["status", "situacao"] },
  { valor: "nomeRede", rotulo: "Nome na rede", nomes: ["nome na rede", "nome de rede", "hostname", "nome da maquina", "maquina"] },
  { valor: "monitor", rotulo: "Monitor secundário (patrimônio)", nomes: ["monitor", "monitor patrimonio", "monitor secundario", "tela secundaria"] },
  { valor: "licenca", rotulo: "Licença", nomes: ["licenca", "licenca usada"] },
  { valor: "guiche", rotulo: "Guichê", nomes: ["guiche"] },
  { valor: "observacao", rotulo: "Observação", nomes: ["observacao", "observacoes", "obs", "anotacoes"] },
] as const;

export type Campo = (typeof CAMPOS)[number]["valor"];
export const rotuloCampo = (c: Campo) => CAMPOS.find((x) => x.valor === c)!.rotulo;
/** Campos que aceitam mais de uma coluna (os valores são juntados). */
export const CAMPOS_MULTIPLOS: Campo[] = ["outrosNumeros", "observacao"];
/** Sem nenhum destes não dá para saber que bem é aquele. */
const CAMPOS_QUE_IDENTIFICAM: Campo[] = ["patrimonio", "descricao", "numSerie", "nomeRede"];

function distancia(a: string, b: string) {
  let ant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const atual = [i];
    for (let j = 1; j <= b.length; j++) {
      atual[j] = Math.min(ant[j] + 1, atual[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    ant = atual;
  }
  return ant[b.length];
}

/** Campo mais provável para um título de coluna; tolera erro de digitação ("Localizção"). */
export function sugerirCampo(titulo: string): Campo | null {
  const t = normalizarTexto(titulo.replace(/n[º°]/gi, "n ").replace(/[().:,\-_/]/g, " "));
  if (!t) return null;
  for (const c of CAMPOS) if ((c.nomes as readonly string[]).includes(t)) return c.valor;
  for (const c of CAMPOS) {
    if (c.nomes.some((n) => n.length >= 7 && distancia(n, t) <= (n.length >= 12 ? 2 : 1))) return c.valor;
  }
  return null;
}

/** 1 → A, 27 → AA. */
export function letraDaColuna(n: number): string {
  return n <= 0 ? "" : letraDaColuna(Math.floor((n - 1) / 26)) + String.fromCharCode(65 + ((n - 1) % 26));
}

const textoFixo = z.string().trim().max(120, "Valor muito longo.");
const posicao = z.number().int().min(1);

export const esquemaTabela = z
  .object({
    aba: z.string().min(1).max(100),
    linhaCabecalho: posicao.max(1_048_576),
    linhaFim: posicao.max(1_048_576),
    colInicio: posicao.max(16_384),
    colFim: posicao.max(16_384),
    /** Número da coluna na aba → campo. Coluna ausente não é importada. */
    colunas: z.record(z.string().regex(/^\d+$/), z.enum(CAMPOS.map((c) => c.valor) as [Campo, ...Campo[]])),
    /** Valor igual para todas as linhas, usado quando nenhuma coluna preenche o campo. */
    fixos: z.object({ descricao: textoFixo, categoria: textoFixo, setor: textoFixo, local: textoFixo }),
    /** Sem coluna nem valor fixo de categoria: descobrir pela descrição. */
    categoriaAutomatica: z.boolean(),
    origemId: z.uuid("Escolha a origem dos bens."),
  })
  .superRefine((t, ctx) => {
    const usados = Object.values(t.colunas);
    const repetido = usados.find((c, i) => usados.indexOf(c) !== i && !CAMPOS_MULTIPLOS.includes(c));
    const erro = (message: string) => ctx.addIssue({ code: "custom", message: `Tabela "${t.aba}": ${message}` });
    if (repetido) erro(`mais de uma coluna está como "${rotuloCampo(repetido)}".`);
    if (!usados.some((c) => CAMPOS_QUE_IDENTIFICAM.includes(c))) {
      erro("diga qual coluna é o patrimônio, a descrição, o nº de série ou o nome na rede.");
    }
  });

export const esquemaImportacao = z.object({
  tabelas: z.array(esquemaTabela).min(1, "Marque pelo menos uma tabela.").max(50, "Tabelas demais de uma vez."),
  /** Não importar de novo o que já está no sistema (mesmo patrimônio, ou mesma série). */
  pularExistentes: z.boolean(),
});

export type ConfigTabela = z.infer<typeof esquemaTabela>;
export type ConfigImportacao = z.infer<typeof esquemaImportacao>;

/** Identifica uma tabela dentro do arquivo: "Computador_Setor!A1". */
export const idTabela = (t: Pick<ConfigTabela, "aba" | "colInicio" | "linhaCabecalho">) =>
  `${t.aba}!${letraDaColuna(t.colInicio)}${t.linhaCabecalho}`;
