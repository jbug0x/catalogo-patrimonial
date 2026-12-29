// Gera a escala de tons do sistema a partir de uma única cor escolhida em Admin > Aparência.
// Sem dependências de servidor: a prévia da tela usa as mesmas contas.

export const TONS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;
export type Tom = (typeof TONS)[number];

type Lab = [number, number, number];

const paraLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const paraSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

function linear(hex: string): Lab {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => paraLinear(c / 255)) as Lab;
}

function paraHex(rgb: number[]) {
  return `#${rgb
    .map((c) => Math.round(Math.min(1, Math.max(0, paraSrgb(Math.max(0, c)))) * 255).toString(16).padStart(2, "0"))
    .join("")}`;
}

// OKLab: clarear e escurecer nele mantém a impressão da cor original.
function paraOklab(hex: string): Lab {
  const [r, g, b] = linear(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}

function deOklab([L, a, b]: Lab) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return paraHex([
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]);
}

const misturar = (de: Lab, para: Lab, t: number) => de.map((v, i) => v + (para[i] - v) * t) as Lab;
const BRANCO: Lab = [1, 0, 0];
const PRETO: Lab = [0, 0, 0];

const luminancia = (hex: string) => {
  const [r, g, b] = linear(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Contraste entre duas cores (WCAG): 4,5 é o mínimo para texto. */
export function contraste(a: string, b: string) {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (escuro + 0.05);
}

export const contrasteComBranco = (hex: string) => contraste(hex, "#ffffff");

/** A própria cor ou, se texto branco não ficar legível sobre ela, a mais próxima que serve. */
export function corLegivel(hex: string): string {
  const base = paraOklab(hex);
  let cor = hex.toLowerCase();
  for (let t = 0.02; contrasteComBranco(cor) < 4.5 && t < 1; t += 0.02) cor = deOklab(misturar(base, PRETO, t));
  return cor;
}

// Quanto cada tom anda da cor principal (700) em direção ao branco ou ao preto.
const CLAREAR: Partial<Record<Tom, number>> = { 50: 0.95, 100: 0.88, 200: 0.76, 300: 0.6, 400: 0.42, 500: 0.26, 600: 0.12 };
const ESCURECER: Partial<Record<Tom, number>> = { 800: 0.16, 900: 0.36 };

export function escalaDeTons(hex: string): Record<Tom, string> {
  const principal = corLegivel(hex);
  const base = paraOklab(principal);
  return Object.fromEntries(
    TONS.map((tom) => {
      if (CLAREAR[tom]) return [tom, deOklab(misturar(base, BRANCO, CLAREAR[tom]))];
      if (ESCURECER[tom]) return [tom, deOklab(misturar(base, PRETO, ESCURECER[tom]))];
      return [tom, principal];
    }),
  ) as Record<Tom, string>;
}

/** Fundo dos quadros no tema escuro (`--color-superficie` em globals.css). */
export const SUPERFICIE_ESCURA = "#151615";
const TINTA_ESCURA = "#0c0d0c";

// No escuro a escala se inverte: os tons baixos somem no fundo, e os altos são o texto.
const APAGAR: Partial<Record<Tom, number>> = { 50: 0.12, 100: 0.18, 200: 0.3, 300: 0.45, 400: 0.6, 500: 0.75, 600: 0.88 };

/** Tons para o tema escuro: a cor escolhida, clareada só se não der para ler sobre o fundo. */
export function escalaEscura(hex: string): Record<Tom, string> {
  // Sobe só a luz: misturar com branco deixaria a cor lavada.
  const [luz, a, b] = paraOklab(hex);
  let principal = hex.toLowerCase();
  for (let l = luz + 0.01; contraste(principal, SUPERFICIE_ESCURA) < 6 && l < 1; l += 0.01) principal = deOklab([l, a, b]);
  const base = paraOklab(principal);
  const fundo = paraOklab(SUPERFICIE_ESCURA);
  return Object.fromEntries(
    TONS.map((tom) => {
      if (APAGAR[tom]) return [tom, deOklab(misturar(fundo, base, APAGAR[tom]))];
      if (ESCURECER[tom]) return [tom, deOklab(misturar(base, BRANCO, ESCURECER[tom]))];
      return [tom, principal];
    }),
  ) as Record<Tom, string>;
}

/** Cor do texto em cima da cor principal. */
export const corSobre = (hex: string) => (contrasteComBranco(hex) >= contraste(hex, TINTA_ESCURA) ? "#ffffff" : TINTA_ESCURA);
