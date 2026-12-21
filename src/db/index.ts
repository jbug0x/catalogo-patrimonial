import "server-only";
import { criarBd, type Bd } from "./conexao";

const url = process.env.DATABASE_URL;
// Durante o `next build` (ex.: dentro do Docker) o banco não existe; a conexão
// do postgres.js só abre na primeira consulta, então basta não exigir a URL ali.
if (!url && process.env.NEXT_PHASE !== "phase-production-build") {
  throw new Error("DATABASE_URL não definida. Veja o arquivo .env.example.");
}

// Em desenvolvimento o hot reload recria os módulos; reaproveita a conexão.
const globalParaDb = globalThis as unknown as { bd?: Bd };
export const db = globalParaDb.bd ?? criarBd(url ?? "").bd;
if (process.env.NODE_ENV !== "production") globalParaDb.bd = db;
