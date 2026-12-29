// Leitura dos textos que vêm do cadastro e das planilhas. Os formatos aceitos nos números
// ficam em regras.ts. Sem dependências de servidor.
import type { TipoCategoria } from "@/db/schema";

/** Sem acentos, minúsculas e espaços simples: para comparar textos digitados de jeitos diferentes. */
export function normalizarTexto(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** "SEM PATRIMÔNIO", "sem patrimonio", "Sem patrimônio." etc. */
export function ehSemPatrimonio(texto: string) {
  return /^sem patrimonio\.?$/.test(normalizarTexto(texto));
}

/**
 * Separa um campo com vários números ("77000000090009 / 9900002 / 77000000090010").
 * Só conta como separador a barra com espaço de pelo menos um lado: "009903/S" é um número só.
 */
export function separarNumeros(texto: string): string[] {
  return texto
    .split(/\s+\/\s*|\s*\/\s+/)
    .map((n) => n.trim())
    .filter(Boolean);
}

/** Tipo provável de uma categoria nova, pelo nome. O administrador pode mudar em Cadastros. */
export function tipoCategoriaPeloNome(nome: string | null): TipoCategoria {
  const n = normalizarTexto(nome ?? "");
  if (/^(computador(es)?|desktops?|notebooks?|laptops?|pcs?)$/.test(n)) return "computador";
  if (/^(monitor(es)?|telas?|telas? secundarias?)$/.test(n)) return "monitor";
  return "geral";
}

/** Para reconhecer o mesmo setor, local ou categoria: ignora maiúsculas, espaços e o º ("4 andar" = "4º andar"). */
export function chaveDeNome(nome: string) {
  return nome.replace(/(\d)\s*[°º]/g, "$1").replace(/\s+/g, " ").trim().toLowerCase();
}

// Na ordem: a primeira que combinar vale ("Suporte de TV" antes de "Suporte de Gabinete").
const CATEGORIAS_POR_PALAVRA: [string, RegExp][] = [
  ["Monitores", /^(monitor|tela)\b/],
  ["Rede", /\b(access point|roteador|switch|patch panel|voice panel|rack|fibra|modem|nobreak de rack)\b/],
  ["Áudio e vídeo", /\b(microfone|camera|webcam|projetor|tv|televisao|televisor|som|amplificador|europower)\b/],
  ["Impressoras", /\b(impressora|multifuncional|scanner)\b/],
  ["Armazenamento", /\b(hd|ssd|pendrive|pen drive)\b/],
  ["Eletrodomésticos", /\b(frigobar|geladeira|micro ?-?ondas|bebedouro|cafeteira|ventilador|ar condicionado)\b/],
  ["Mobiliário", /\b(armario|mesa|cadeira|gaveteiro|estante|sofa|poltrona|suporte de gabinete)\b/],
  ["Computadores", /^(pc|computador|desktop|notebook|laptop)\b|\bprobook\b/],
];

/** Categoria provável de um bem pela descrição; null quando não dá para dizer. */
export function categoriaPelaDescricao(descricao: string): string | null {
  const d = normalizarTexto(descricao);
  return CATEGORIAS_POR_PALAVRA.find(([, re]) => re.test(d))?.[0] ?? null;
}
