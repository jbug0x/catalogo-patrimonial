import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

// Endereços desta máquina na rede: sem eles o `next dev` bloqueia o JavaScript
// de quem abre o app por http://<ip>:3030 (ex.: testando no celular).
const ipsLocais = Object.values(networkInterfaces())
  .flatMap((lista) => lista ?? [])
  .filter((i) => i.family === "IPv4" && !i.internal)
  .map((i) => i.address);

const nextConfig: NextConfig = {
  // Gera um servidor Node enxuto em .next/standalone, usado pela imagem Docker.
  output: "standalone",
  // Fica fora do empacotamento: o unzipper, usado pelo exceljs, cita o SDK da AWS (opcional,
  // não instalado) e o Turbopack não compila sem ele.
  serverExternalPackages: ["exceljs"],
  // Só vale para o `next dev`.
  allowedDevOrigins: ipsLocais,
  experimental: {
    // A planilha de importação vai por Server Action; o padrão (1 MB) é pouco.
    serverActions: { bodySizeLimit: "10mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
