import Link from "next/link";
import { classesBotao } from "./ui";

/** Anterior e próxima, com a página atual no meio. Com uma página só, não aparece. */
export function Paginacao({ pagina, total, link, className }: { pagina: number; total: number; link: (pagina: number) => string; className?: string }) {
  if (total <= 1) return null;
  const botao = (p: number, rotulo: string) =>
    p >= 1 && p <= total ? (
      <Link href={link(p)} className={classesBotao("secundario", true)}>
        {rotulo}
      </Link>
    ) : (
      <span />
    );
  return (
    <nav aria-label="Páginas" className={`grid grid-cols-[1fr_auto_1fr] items-center text-sm *:last:justify-self-end *:first:justify-self-start ${className ?? ""}`}>
      {botao(pagina - 1, "‹ Anterior")}
      <span className="text-slate-600">
        Página {pagina} de {total}
      </span>
      {botao(pagina + 1, "Próxima ›")}
    </nav>
  );
}
