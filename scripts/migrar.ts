// Aplica as migrações da pasta ./drizzle no banco de DATABASE_URL.
import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definida.");

  const conexao = postgres(url, { max: 1, onnotice: () => {} });
  await migrate(drizzle({ client: conexao }), { migrationsFolder: "./drizzle" });
  await conexao.end();
  console.log("Migrações aplicadas.");
}

main().catch((erro) => {
  console.error(erro);
  process.exit(1);
});
