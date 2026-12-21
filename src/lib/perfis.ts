import type { Perfil } from "@/db/schema";

export const PERFIS: { valor: Perfil; rotulo: string; descricao: string }[] = [
  { valor: "administrador", rotulo: "Administrador", descricao: "tudo, inclusive usuários, cadastros e importação" },
  { valor: "tecnico", rotulo: "Técnico", descricao: "cadastra, edita, movimenta e faz vistorias" },
  { valor: "consulta", rotulo: "Consulta", descricao: "só consulta e exporta" },
];

export const rotuloPerfil = (p: Perfil) => PERFIS.find((x) => x.valor === p)?.rotulo ?? p;

/** Pode cadastrar, editar e movimentar bens. */
export const podeEditar = (p: Perfil) => p === "administrador" || p === "tecnico";
export const ehAdministrador = (p: Perfil) => p === "administrador";
