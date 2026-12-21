import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Nos testes não há "react-server": o pacote só serve para barrar import no navegador.
      "server-only": fileURLToPath(new URL("./tests/apoio/vazio.ts", import.meta.url)),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: ["./tests/apoio/preparar-banco.ts"],
    // Os testes de banco usam o mesmo banco de teste: um arquivo por vez.
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
