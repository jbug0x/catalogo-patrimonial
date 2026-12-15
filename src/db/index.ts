import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
// Durante o `next build` (ex.: dentro do Docker) o banco não existe; a conexão
// do postgres.js só abre na primeira consulta, então basta não exigir a URL ali.
if (!url && process.env.NEXT_PHASE !== "phase-production-build") {
  throw new Error("DATABASE_URL não definida. Veja o arquivo .env.example.");
}

// Em desenvolvimento o hot reload recria os módulos; reaproveita a conexão.
const globalParaDb = globalThis as unknown as { conexao?: postgres.Sql };
const conexao = globalParaDb.conexao ?? postgres(url ?? "", { max: 10 });
if (process.env.NODE_ENV !== "production") globalParaDb.conexao = conexao;

export const db = drizzle({ client: conexao, schema });
