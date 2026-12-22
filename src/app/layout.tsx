import type { Metadata, Viewport } from "next";
import { Nunito, Open_Sans } from "next/font/google";
import "./globals.css";

// As mesmas do Hub: Nunito nos títulos, Open Sans no texto. Baixadas no build e servidas por nós.
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"] });
const openSans = Open_Sans({ variable: "--font-open-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Patrimônio GTI/NUINF", template: "%s · Patrimônio GTI/NUINF" },
  description: "Cadastro e inventário de patrimônio.",
};

export const viewport: Viewport = {
  themeColor: "#013974",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${nunito.variable} ${openSans.variable} h-full antialiased`}>
      <body className="min-h-full bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
