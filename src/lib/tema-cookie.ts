import "server-only";
import { cookies } from "next/headers";
import { COOKIE_TEMA, lerValorDoTema } from "./tema";

export const lerTema = async () => lerValorDoTema((await cookies()).get(COOKIE_TEMA)?.value);
