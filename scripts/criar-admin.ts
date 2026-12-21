// Cria (ou redefine a senha de) um usuário admin.
// Uso: pnpm admin:criar <login> "<Nome>" <senha>
//  ou: ADMIN_LOGIN=... ADMIN_NOME=... ADMIN_SENHA=... pnpm admin:criar
import "dotenv/config";
import bcrypt from "bcryptjs";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { usuarios } from "../src/db/schema";

async function main() {
  const [argLogin, argNome, argSenha] = process.argv.slice(2);
  const login = (argLogin ?? process.env.ADMIN_LOGIN ?? "").trim().toLowerCase();
  const nome = (argNome ?? process.env.ADMIN_NOME ?? "Administrador").trim();
  const senha = argSenha ?? process.env.ADMIN_SENHA ?? "";

  if (!/^[a-z0-9._-]{3,40}$/.test(login)) {
    throw new Error("Login inválido: use 3 a 40 caracteres (letras, números, . _ -).");
  }
  if (senha.length < 8) throw new Error("A senha precisa ter pelo menos 8 caracteres.");

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definida.");
  const conexao = postgres(url, { max: 1 });
  const db = drizzle({ client: conexao });

  const senhaHash = await bcrypt.hash(senha, 12);
  await db
    .insert(usuarios)
    .values({ login, nome, senhaHash, perfil: "administrador", ativo: true })
    .onConflictDoUpdate({
      target: usuarios.login,
      set: { senhaHash, perfil: "administrador", ativo: true, nome },
    });

  await conexao.end();
  console.log(`Admin "${login}" pronto.`);
}

main().catch((erro) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
