"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { usuarios } from "@/db/schema";
import { criarSessao, encerrarSessao } from "@/lib/auth";
import type { EstadoForm } from "@/lib/formularios";
import { limparErrosLogin, loginBloqueado, registrarErroLogin } from "@/lib/limite-login";

// Hash de uma senha qualquer: comparar contra ele quando o login não existe
// faz a resposta demorar o mesmo tempo, sem revelar quais logins existem.
const HASH_FALSO = bcrypt.hashSync("senha-que-nao-existe", 12);

export async function entrar(_: EstadoForm, dados: FormData): Promise<EstadoForm> {
  const login = String(dados.get("login") ?? "").trim().toLowerCase();
  const senha = String(dados.get("senha") ?? "");

  if (!login || !senha) return { erro: "Informe login e senha." };
  if (loginBloqueado(login)) {
    return { erro: "Muitas tentativas erradas. Tente de novo em 15 minutos." };
  }

  const [usuario] = await db
    .select({ id: usuarios.id, senhaHash: usuarios.senhaHash, ativo: usuarios.ativo })
    .from(usuarios)
    .where(eq(usuarios.login, login))
    .limit(1);

  const senhaOk = await bcrypt.compare(senha, usuario?.senhaHash ?? HASH_FALSO);
  if (!usuario || !senhaOk || !usuario.ativo) {
    registrarErroLogin(login);
    return { erro: "Login ou senha incorretos." };
  }

  limparErrosLogin(login);
  await criarSessao(usuario.id);
  redirect("/");
}

export async function sair() {
  await encerrarSessao();
  redirect("/login");
}
