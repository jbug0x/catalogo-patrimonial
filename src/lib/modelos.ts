// Modelo de configuração: aparência, origens e formatos de número num arquivo só, para guardar,
// levar a outra instalação e trocar. Não leva bens, usuários nem senhas. As origens são ligadas
// pelo nome, porque os ids mudam de uma instalação para outra.
import { z } from "zod";
import { esquemaAparencia, ROTULOS_APARENCIA, TAMANHO_MAXIMO_LOGO, tipoDaLogo } from "./aparencia";
import { esquemaNome, primeiroErro } from "./formularios";
import { descreverFormato, esquemaFormatoCom, type Origem, type Regras } from "./regras";

const TIPO = "modelo-de-configuracao-de-patrimonio";
const VERSAO = 1;
export const TAMANHO_MAXIMO_ARQUIVO = 1024 * 1024;

/** Onde fica guardada, sozinha, a configuração de antes da última troca. */
export const NOME_ANTERIOR = "Configuração anterior";

const chave = (nome: string) => nome.trim().toLowerCase();
const temRepetido = (nomes: string[]) => new Set(nomes.map(chave)).size < nomes.length;

const bytesDe = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
const esquemaLogo = z.string().transform((base64, ctx) => {
  try {
    const bytes = bytesDe(base64);
    if (bytes.length <= TAMANHO_MAXIMO_LOGO && tipoDaLogo(bytes)) return base64;
  } catch {
    // Não é base64.
  }
  ctx.addIssue("A logo do modelo precisa ser PNG, JPG ou WebP de até 500 KB.");
  return z.NEVER;
});

export const esquemaModelo = z
  .object({
    // O link do código-fonte fica de fora: é de cada instalação.
    aparencia: esquemaAparencia.omit({ codigoFonte: true }).extend({ logo: esquemaLogo.nullable() }),
    origens: z
      .array(z.object({ nome: esquemaNome("o nome da origem", 80), cobraSerie: z.boolean(), padrao: z.boolean(), ativo: z.boolean() }))
      .max(200, "O modelo tem origens demais."),
    formatos: z.array(esquemaFormatoCom({ origem: z.string().trim().nullable() })).max(200, "O modelo tem formatos demais."),
  })
  .superRefine((m, ctx) => {
    const nomes = m.origens.map((o) => o.nome);
    if (temRepetido(nomes)) ctx.addIssue("O modelo tem duas origens com o mesmo nome.");
    if (temRepetido(m.formatos.map((f) => f.nome))) ctx.addIssue("O modelo tem dois formatos com o mesmo nome.");
    if (m.origens.filter((o) => o.padrao && o.ativo).length !== 1 || m.origens.filter((o) => o.padrao).length !== 1)
      ctx.addIssue("O modelo precisa ter uma origem padrão, e só uma, ativa.");
    const semOrigem = m.formatos.find((f) => f.origem !== null && !nomes.some((n) => chave(n) === chave(f.origem!)));
    if (semOrigem) ctx.addIssue(`O formato "${semOrigem.nome}" cita uma origem que não está no modelo.`);
  });

export type Modelo = z.infer<typeof esquemaModelo>;

export const esquemaNomeModelo = esquemaNome("o nome do modelo", 80);

export class ErroModelo extends Error {}

export function gerarArquivo(nome: string, modelo: Modelo) {
  return JSON.stringify({ tipo: TIPO, versao: VERSAO, nome, ...modelo }, null, 2) + "\n";
}

export function lerArquivo(texto: string): { nome: string; modelo: Modelo } {
  let dados: unknown;
  try {
    // O Postgres não guarda o caractere nulo.
    if (/\\u0000/.test(texto)) throw new Error();
    dados = JSON.parse(texto.replace(/^\uFEFF/, ""));
  } catch {
    throw new ErroModelo("O arquivo não é um JSON válido.");
  }
  const cabeca = z.object({ tipo: z.literal(TIPO), versao: z.number(), nome: z.unknown() }).safeParse(dados);
  if (!cabeca.success) throw new ErroModelo("Este arquivo não é um modelo de configuração deste sistema.");
  if (cabeca.data.versao > VERSAO) throw new ErroModelo("Este modelo é de uma versão mais nova do sistema. Atualize antes de importar.");
  const nome = esquemaNomeModelo.safeParse(cabeca.data.nome);
  if (!nome.success) throw new ErroModelo("O modelo está sem nome, ou o nome é longo demais.");
  const modelo = esquemaModelo.safeParse(dados);
  if (!modelo.success) {
    const { path } = modelo.error.issues[0];
    throw new ErroModelo(`${primeiroErro(modelo.error)}${path.length ? ` (em ${path.join(" > ")})` : ""}`);
  }
  return { nome: nome.data, modelo: modelo.data };
}

/** Nome livre: "Prefeitura", "Prefeitura (2)"… */
export function nomeLivre(nome: string, usados: string[]) {
  const ocupados = new Set([...usados, NOME_ANTERIOR].map(chave));
  if (!ocupados.has(chave(nome))) return nome;
  for (let n = 2; ; n++) {
    const sufixo = ` (${n})`;
    const tentativa = nome.slice(0, 80 - sufixo.length) + sufixo;
    if (!ocupados.has(chave(tentativa))) return tentativa;
  }
}

type Grupo = "Aparência" | "Origens" | "Formatos de número";
export type Mudanca = { grupo: Grupo; texto: string };

const simNao = (v: boolean) => (v ? "sim" : "não");
const descreverOrigem = (o: Modelo["origens"][number]) => ({
  nome: o.nome,
  "cobra nº de série": simNao(o.cobraSerie),
  padrão: simNao(o.padrao),
  ativa: simNao(o.ativo),
});
const descreverFormatoDoModelo = (f: Modelo["formatos"][number]) => ({ nome: f.nome, formato: descreverFormato(f), "vale para": f.origem ?? "qualquer origem" });

/**
 * O que muda ao trocar `de` por `para`. Vazio = configurações iguais.
 * `emUso` diz se algum bem usa a origem: a que sobra é removida ou, se estiver em uso, desativada.
 */
export function compararModelos(de: Modelo, para: Modelo, emUso: (origem: string) => boolean = () => false): Mudanca[] {
  const mudancas: Mudanca[] = [];
  for (const campo of Object.keys(ROTULOS_APARENCIA) as (keyof typeof ROTULOS_APARENCIA)[]) {
    if (campo === "codigoFonte" || de.aparencia[campo] === para.aparencia[campo]) continue;
    mudancas.push({
      grupo: "Aparência",
      texto: `${ROTULOS_APARENCIA[campo]}: ${de.aparencia[campo] || "em branco"} → ${para.aparencia[campo] || "em branco"}`,
    });
  }
  if (de.aparencia.logo !== para.aparencia.logo) {
    mudancas.push({ grupo: "Aparência", texto: para.aparencia.logo ? (de.aparencia.logo ? "Troca a logo" : "Coloca uma logo") : "Tira a logo" });
  }

  const listas = <T extends { nome: string }>(
    grupo: Grupo,
    antes: T[],
    depois: T[],
    descrever: (x: T) => Record<string, string>,
    sai: (x: T) => string | null,
  ) => {
    for (const d of depois) {
      const a = antes.find((x) => chave(x.nome) === chave(d.nome));
      const novo = descrever(d);
      if (!a) {
        const detalhes = Object.entries(novo).filter(([k]) => k !== "nome");
        mudancas.push({ grupo, texto: `Entra "${d.nome}" (${detalhes.map(([k, v]) => `${k}: ${v}`).join("; ")})` });
        continue;
      }
      const velho = descrever(a);
      const campos = Object.keys(novo).filter((k) => (k === "vale para" ? chave(velho[k]) !== chave(novo[k]) : velho[k] !== novo[k]));
      if (campos.length) mudancas.push({ grupo, texto: `Muda "${a.nome}" (${campos.map((k) => `${k}: ${velho[k]} → ${novo[k]}`).join("; ")})` });
    }
    for (const a of antes) {
      if (depois.some((x) => chave(x.nome) === chave(a.nome))) continue;
      const texto = sai(a);
      if (texto) mudancas.push({ grupo, texto });
    }
  };
  listas("Origens", de.origens, para.origens, descreverOrigem, (o) => {
    if (!emUso(o.nome)) return `Sai "${o.nome}"`;
    // Já desativada e fora do modelo: continua como está.
    return o.ativo || o.padrao ? `Desativa "${o.nome}", que continua nos bens que já a usam` : null;
  });
  listas("Formatos de número", de.formatos, para.formatos, descreverFormatoDoModelo, (f) => `Sai "${f.nome}"`);
  return mudancas;
}

/** As regras como ficariam com o modelo, para contar as pendências antes de trocar. */
export function regrasComModelo(atuais: Regras, modelo: Modelo): Regras {
  const idDe = (nome: string) => atuais.origens.find((o) => chave(o.nome) === chave(nome))?.id ?? `nova:${chave(nome)}`;
  const doModelo: Origem[] = modelo.origens.map((o) => ({ ...o, id: idDe(o.nome) }));
  const sobram = atuais.origens.filter((o) => !doModelo.some((d) => d.id === o.id)).map((o) => ({ ...o, padrao: false, ativo: false }));
  return {
    origens: [...doModelo, ...sobram],
    formatos: modelo.formatos.map(({ origem, ...f }) => ({ ...f, id: f.nome, origemId: origem === null ? null : idDe(origem) })),
  };
}

/** "3 origens, 4 formatos, com logo". */
export function resumirModelo(m: Modelo) {
  const conta = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
  return [
    conta(m.origens.length, "origem", "origens"),
    conta(m.formatos.length, "formato de número", "formatos de número"),
    m.aparencia.logo ? "com logo" : "sem logo",
  ].join(", ");
}
