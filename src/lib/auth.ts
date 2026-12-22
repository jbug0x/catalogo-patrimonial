import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { sessoes, usuarios, type Perfil } from "@/db/schema";
import { COOKIE_SESSAO } from "./cookie-sessao";

const DURACAO_SESSAO_MS = 30 * 24 * 60 * 60 * 1000; // 30 dias

export type UsuarioAtual = {
  id: string;
  nome: string;
  login: string;
  perfil: Perfil;
};

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function cookieSeguro() {
  // Em desenvolvimento o acesso é por http; com Secure, o navegador descartaria
  // o cookie de quem abre pelo IP da rede.
  if (process.env.NODE_ENV !== "production") return false;
  return process.env.COOKIE_SEGURO !== "false";
}

export async function criarSessao(usuarioId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiraEm = new Date(Date.now() + DURACAO_SESSAO_MS);
  await db.insert(sessoes).values({ id: hashToken(token), usuarioId, expiraEm });

  (await cookies()).set(COOKIE_SESSAO, token, {
    httpOnly: true,
    secure: cookieSeguro(),
    sameSite: "lax",
    path: "/",
    expires: expiraEm,
  });
}

export async function encerrarSessao() {
  const jar = await cookies();
  const token = jar.get(COOKIE_SESSAO)?.value;
  if (token) await db.delete(sessoes).where(eq(sessoes.id, hashToken(token)));
  jar.delete(COOKIE_SESSAO);
}

/** Remove todas as sessões de um usuário (ex.: ao desativar ou trocar a senha). */
export async function encerrarSessoesDoUsuario(usuarioId: string) {
  await db.delete(sessoes).where(eq(sessoes.usuarioId, usuarioId));
}

/** Usuário logado, ou null. Memorizado por requisição. */
export const obterUsuarioAtual = cache(async (): Promise<UsuarioAtual | null> => {
  const token = (await cookies()).get(COOKIE_SESSAO)?.value;
  if (!token) return null;

  const [linha] = await db
    .select({
      id: usuarios.id,
      nome: usuarios.nome,
      login: usuarios.login,
      perfil: usuarios.perfil,
    })
    .from(sessoes)
    .innerJoin(usuarios, eq(usuarios.id, sessoes.usuarioId))
    .where(
      and(
        eq(sessoes.id, hashToken(token)),
        gt(sessoes.expiraEm, new Date()),
        eq(usuarios.ativo, true),
      ),
    )
    .limit(1);

  return linha ?? null;
});

/** Use em páginas e Server Actions: garante usuário logado. */
export async function exigirUsuario(): Promise<UsuarioAtual> {
  const usuario = await obterUsuarioAtual();
  if (!usuario) redirect("/login");
  return usuario;
}

/** Use em páginas e Server Actions do admin. */
export async function exigirAdmin(): Promise<UsuarioAtual> {
  const usuario = await exigirUsuario();
  if (usuario.perfil !== "administrador") redirect("/");
  return usuario;
}

/** Use onde a ação altera bens: administrador ou técnico. */
export async function exigirEditor(): Promise<UsuarioAtual> {
  const usuario = await exigirUsuario();
  if (usuario.perfil === "consulta") redirect("/");
  return usuario;
}

/** IP de quem fez a requisição (para a auditoria). Atrás de proxy, o primeiro do X-Forwarded-For. */
export async function ipDaRequisicao(): Promise<string | null> {
  const h = await headers();
  const encaminhado = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (encaminhado || h.get("x-real-ip") || null)?.slice(0, 64) ?? null;
}
