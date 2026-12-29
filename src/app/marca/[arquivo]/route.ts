import { eq } from "drizzle-orm";
import { db } from "@/db";
import { aparencia } from "@/db/schema";

/** A logo da instituição. Pública: aparece na tela de login. */
export async function GET() {
  const [a] = await db.select({ logo: aparencia.logo, tipo: aparencia.logoTipo }).from(aparencia).where(eq(aparencia.id, 1));
  if (!a?.logo || !a.tipo) return new Response("Sem logo", { status: 404 });
  return new Response(new Uint8Array(Buffer.from(a.logo, "base64")), {
    headers: {
      "Content-Type": a.tipo,
      // O endereço muda quando a logo muda.
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
