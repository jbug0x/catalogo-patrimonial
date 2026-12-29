"use server";

import { cookies } from "next/headers";
import { COOKIE_TEMA, lerValorDoTema } from "@/lib/tema";

/** Troca entre claro e escuro. Vale também antes de entrar: é só uma preferência do navegador. */
export async function trocarTema() {
  const jar = await cookies();
  const novo = lerValorDoTema(jar.get(COOKIE_TEMA)?.value) === "escuro" ? "claro" : "escuro";
  jar.set(COOKIE_TEMA, novo, { path: "/", maxAge: 365 * 24 * 60 * 60, sameSite: "lax", httpOnly: true });
}
