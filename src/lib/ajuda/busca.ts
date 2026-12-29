// Busca da Ajuda: recebe uma pergunta escrita de qualquer jeito e acha o artigo que responde.
// Não há IA: as palavras são reduzidas ao radical, trocadas por sinônimos e comparadas com as
// do manual. Palavra rara pesa mais que palavra comum.
import { normalizarTexto } from "../patrimonio";
import type { Perfil } from "@/db/schema";
import { ARTIGOS, podeLer, type Artigo } from "./artigos";

/** Palavras que aparecem em qualquer pergunta e não dizem o assunto. */
const VAZIAS = new Set(
  `a ao aos aquela aquele aqui as ate com como consigo da das de dele dela deles depois dizer do dos e ela ele eles em entao era essa esse esta estao estar
  estou eu favor faco faz fazer fica foi for fui gostaria ha ir isso isto ja la lo mais mas me mesma meu meus minha minhas muito na nao nas nem no nos num numa
  o oi ola os ou onde para pela pelo pelos por porque posso pode poder pra preciso precisa pro qual quais quando que quer quero queria se sao ser seu sua
  so sobre sistema ta tambem te tem tenho ter to tudo um uma umas uns vai vou voce voces ajuda duvida bom boa dia tarde noite obrigado`.split(/\s+/),
);

/** Cada linha é um grupo de palavras que, aqui, querem dizer a mesma coisa. */
const SINONIMOS = `
criar cadastrar adicionar incluir inserir registrar lancar botar colocar novo nova novos novas acrescentar
mudar trocar alterar editar modificar atualizar corrigir ajustar arrumar consertei personalizar
excluir apagar deletar remover tirar eliminar exclusao
mover movimentar movimentacao transferir transferencia remanejar deslocar
buscar procurar achar encontrar pesquisar pesquisa localizar busca
bem bens item itens equipamento equipamentos objeto material aparelho coisa movel moveis cadeira mesa armario impressora telefone
usuario usuarios pessoa pessoas funcionario funcionarios colega servidora colaborador operador alguem
computador computadores pc pcs maquina maquinas notebook notebooks desktop cpu micro
monitor monitores tela telas
setor setores departamento departamentos divisao gerencia secretaria
local locais sala salas andar andares lugar predio localizacao deposito
planilha planilhas excel xlsx xls csv
importar importacao carregar subir trazer
exportar baixar download extrair
aparencia visual cor cores logo logotipo logomarca tema layout design
acesso permissao permissoes
pendencia pendencias pendente pendentes alerta alertas aviso avisos
foto fotos imagem imagens fotografia
resumo relatorio relatorios grafico graficos estatistica estatisticas dashboard painel
quantidade quantos quantas total totais contagem
repetido repetida repetidos duplicado duplicada duplicados duplicidade duplicata
plaqueta plaquetas etiqueta etiquetas placa tombamento tombo patrimonio patrimonios
numero numeros numeracao
historico alteracoes auditoria
conservacao estado condicao
status situacao
varios varias muitos muitas lote massa todos todas juntos
conserto manutencao quebrado quebrada quebrou estragado defeito
baixa baixado descartar descarte descartado
cedido cedidos cedida emprestado emprestados emprestar
desativar inativar desligar bloquear bloqueado bloqueada desativado inativo
entrar login logar acessar
formato formatos mascara padrao
modelo modelos configuracao configuracoes configurar
desfazer reverter voltar
senha senhas`
  .trim()
  .split("\n")
  .map((l) => l.trim().split(/\s+/));

const FINAIS =
  "amentos imentos amento imento acoes icoes acao icao adores ador ados idos adas idas ando endo indo aram eram iram ado ido ada ida ava ar er ir ou ei eu am em os as es is a e i o u s".split(" ");

/** Radical da palavra: "cadastro", "cadastrar" e "cadastrei" viram "cadastr". */
export function radical(palavra: string) {
  const p = palavra.replace(/ns$/, "m").replace(/([aeou])is$/, "$1l");
  for (const f of FINAIS) if (p.endsWith(f) && p.length - f.length >= 3) return p.slice(0, -f.length);
  return p;
}

const porPalavra = new Map<string, string>();
const porRadical = new Map<string, string>();
for (const grupo of SINONIMOS) {
  for (const p of grupo) {
    if (!porPalavra.has(p)) porPalavra.set(p, grupo[0]);
    if (!porRadical.has(radical(p))) porRadical.set(radical(p), grupo[0]);
  }
}

// A palavra inteira vem antes do radical: "baixa" (do patrimônio) não é "baixar" (o arquivo).
const conceito = (p: string) => porPalavra.get(p) ?? porRadical.get(radical(p)) ?? radical(p);

const palavras = (texto: string) =>
  normalizarTexto(texto)
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length > 1 && !VAZIAS.has(p));

const conceitos = (texto: string) => new Set(palavras(texto).map(conceito));

/** Trocas, faltas, sobras e inversões de letras entre duas palavras, até o limite. */
function distancia(a: string, b: string, limite: number) {
  if (Math.abs(a.length - b.length) > limite) return limite + 1;
  let antes: number[] = [];
  let linha = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nova = [i];
    for (let j = 1; j <= b.length; j++) {
      const troca = a[i - 1] === b[j - 1] ? 0 : 1;
      nova[j] = Math.min(linha[j] + 1, nova[j - 1] + 1, linha[j - 1] + troca);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) nova[j] = Math.min(nova[j], antes[j - 2] + 1);
    }
    antes = linha;
    linha = nova;
  }
  return linha[b.length];
}

type Indice = {
  artigos: { artigo: Artigo; frases: Set<string>[]; forte: Set<string>; resumo: Set<string>; corpo: Set<string> }[];
  peso: (c: string) => number;
  conhecidos: Set<string>;
  /** Palavras como foram escritas no manual e nos sinônimos, para consertar erro de digitação. */
  vocabulario: string[];
};

export function indexar(artigos: Artigo[]): Indice {
  const itens = artigos.map((artigo) => {
    const frases = [artigo.titulo, ...artigo.perguntas].map(conceitos);
    return {
      artigo,
      frases,
      forte: new Set(frases.flatMap((f) => [...f])),
      resumo: conceitos(artigo.resumo),
      corpo: conceitos([...(artigo.passos ?? []), ...(artigo.notas ?? [])].join(" ")),
    };
  });
  const emQuantos = new Map<string, number>();
  for (const i of itens) for (const c of i.forte) emQuantos.set(c, (emQuantos.get(c) ?? 0) + 1);
  const conhecidos = new Set(itens.flatMap((i) => [...i.forte, ...i.resumo, ...i.corpo]));
  const escritas = artigos.flatMap((a) => palavras([a.titulo, a.resumo, ...a.perguntas, ...(a.passos ?? []), ...(a.notas ?? [])].join(" ")));
  return {
    artigos: itens,
    // Palavra que o manual não tem pesa pouco: "cadastrar uma geladeira" ainda é "cadastrar".
    peso: (c) => (conhecidos.has(c) ? Math.log(1 + artigos.length / (emQuantos.get(c) ?? 1)) : 1.5),
    conhecidos,
    vocabulario: [...new Set([...escritas, ...porPalavra.keys()])],
  };
}

/** Os conceitos da pergunta, com a palavra mais parecida no lugar da que ninguém conhece. */
function entender(pergunta: string, indice: Indice) {
  const achados = new Set<string>();
  for (const p of palavras(pergunta)) {
    const c = conceito(p);
    if (indice.conhecidos.has(c)) {
      achados.add(c);
      continue;
    }
    const limite = p.length >= 8 ? 2 : p.length >= 4 ? 1 : 0;
    let melhor: string | null = null;
    let menor = limite + 1;
    for (const v of limite ? indice.vocabulario : []) {
      const d = distancia(p, v, limite);
      if (d < menor && indice.conhecidos.has(conceito(v))) [melhor, menor] = [v, d];
    }
    achados.add(melhor ? conceito(melhor) : c);
  }
  return achados;
}

export type Achado = { artigo: Artigo; nota: number };

/** Abaixo disto o artigo nem aparece. */
const MINIMO = 0.3;
/** A partir daqui o artigo pode ser mostrado como a resposta… */
export const CERTEZA = 0.55;
/** …desde que não esteja empatado com outro. */
const EMPATE = 0.05;

/** Artigos que respondem à pergunta, do melhor para o pior. A nota vai de 0 a 1. */
export function buscar(pergunta: string, indice: Indice): Achado[] {
  const pedidos = [...entender(pergunta, indice)];
  if (!pedidos.length) return [];
  const somar = (cs: Iterable<string>) => [...cs].reduce((s, c) => s + indice.peso(c), 0);
  const total = somar(pedidos);

  return indice.artigos
    .map(({ artigo, frases, forte, resumo, corpo }) => {
      // Quanto da pergunta o artigo cobre…
      const cobre = pedidos.reduce((s, c) => s + indice.peso(c) * (forte.has(c) ? 1 : resumo.has(c) ? 0.6 : corpo.has(c) ? 0.4 : 0), 0) / total;
      // …e quanto ela se parece com a frase mais próxima dele.
      const parecida = Math.max(
        ...frases.map((f) => {
          const comum = somar(pedidos.filter((c) => f.has(c)));
          return (2 * comum) / (total + somar(f));
        }),
      );
      return { artigo, nota: 0.5 * cobre + 0.5 * parecida };
    })
    .filter((a) => a.nota >= MINIMO)
    .sort((a, b) => b.nota - a.nota);
}

const indice = indexar(ARTIGOS);
const MAX_PERGUNTA = 200;
const MAX_OPCOES = 4;

export type Resposta = {
  /** O artigo que responde. Nulo quando a busca está em dúvida ou não achou. */
  artigo: Artigo | null;
  /** Outros assuntos parecidos. */
  opcoes: Artigo[];
  /** A resposta existe, mas é coisa que o perfil da pessoa não faz. */
  restrito: Artigo | null;
};

export function responder(pergunta: string, perfil: Perfil): Resposta {
  const todos = buscar(pergunta.slice(0, MAX_PERGUNTA), indice);
  const lidos = todos.filter((a) => podeLer(a.artigo, perfil));
  const [primeiro, segundo] = lidos;

  const restrito = todos[0] && todos[0] !== primeiro && todos[0].nota >= CERTEZA ? todos[0].artigo : null;
  const certo = !restrito && primeiro && primeiro.nota >= CERTEZA && primeiro.nota - (segundo?.nota ?? 0) >= EMPATE;
  return {
    artigo: certo ? primeiro.artigo : null,
    opcoes: lidos.slice(certo ? 1 : 0, (certo ? 1 : 0) + MAX_OPCOES).map((a) => a.artigo),
    restrito,
  };
}
