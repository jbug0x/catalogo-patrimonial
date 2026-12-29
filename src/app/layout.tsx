import type { Metadata, Viewport } from "next";
import { Nunito, Open_Sans } from "next/font/google";
import type { CSSProperties } from "react";
import { tituloDoSistema, variaveisCss } from "@/lib/aparencia";
import { lerAparencia } from "@/lib/aparencia-bd";
import { escalaDeTons } from "@/lib/cores";
import "./globals.css";

// Nunito nos títulos, Open Sans no texto. Baixadas no build e servidas por nós.
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"] });
const openSans = Open_Sans({ variable: "--font-open-sans", subsets: ["latin"] });

/** Uma caixa na cor principal: o ícone acompanha a aparência escolhida. */
function icone(corPrincipal: string) {
  const tons = escalaDeTons(corPrincipal);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${tons[700]}"/>` +
    `<path d="M32 13 15 22.500v19L32 51l17-9.500v-19zM15 22.500 32 32l17-9.500M32 32v19" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export async function generateMetadata(): Promise<Metadata> {
  const aparencia = await lerAparencia();
  const titulo = tituloDoSistema(aparencia);
  return {
    title: { default: titulo, template: `%s · ${titulo}` },
    description: "Cadastro e inventário de patrimônio.",
    icons: { icon: { url: icone(aparencia.corPrincipal), type: "image/svg+xml" } },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const { corPrincipal } = await lerAparencia();
  return { themeColor: escalaDeTons(corPrincipal)[800], width: "device-width", initialScale: 1 };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const aparencia = await lerAparencia();
  return (
    <html
      lang="pt-BR"
      className={`${nunito.variable} ${openSans.variable} h-full antialiased`}
      style={variaveisCss(aparencia) as CSSProperties}
    >
      <body className="min-h-full bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
