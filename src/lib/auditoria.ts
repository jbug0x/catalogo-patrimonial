// Gravação da trilha de auditoria. Recebe o banco ou a transação em curso, para que o
// registro só exista se a alteração também for gravada.
import type { BdOuTransacao } from "@/db/conexao";
import { auditoria } from "@/db/schema";

export type RegistroAuditoria = {
  usuarioId: string | null;
  entidade: string;
  entidadeId?: string | null;
  acao: string;
  antes?: unknown;
  depois?: unknown;
  ip?: string | null;
};

export async function registrarAuditoria(bd: BdOuTransacao, ...registros: RegistroAuditoria[]) {
  if (!registros.length) return;
  await bd.insert(auditoria).values(
    registros.map((r) => ({
      usuarioId: r.usuarioId,
      entidade: r.entidade,
      entidadeId: r.entidadeId ?? null,
      acao: r.acao,
      antes: r.antes ?? null,
      depois: r.depois ?? null,
      ip: r.ip ?? null,
    })),
  );
}
