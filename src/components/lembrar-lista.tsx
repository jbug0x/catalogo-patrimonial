"use client";

import { useEffect } from "react";

type Lembrada = { url: string; y: number };

const chave = (tela: string) => `patrimonio:lista:${tela}`;

/** Última lista vista nesta aba do navegador, com os filtros e a posição da rolagem. */
export function listaLembrada(tela: string): Lembrada | null {
  try {
    return JSON.parse(sessionStorage.getItem(chave(tela)) ?? "null");
  } catch {
    return null;
  }
}

/**
 * Fica numa tela de lista: guarda os filtros (`url`) para o menu reabrir igual e, ao voltar
 * para a mesma lista, rola até onde se estava.
 */
export function LembrarLista({ tela, url }: { tela: string; url: string }) {
  useEffect(() => {
    const guardar = (y: number) => {
      try {
        sessionStorage.setItem(chave(tela), JSON.stringify({ url, y }));
      } catch {
        // Navegador sem armazenamento: só perde a comodidade.
      }
    };
    const antes = listaLembrada(tela);
    const y = antes?.url === url ? antes.y : 0;
    guardar(y);
    // Depois do Next, que leva toda página nova para o topo.
    const quadro = y ? requestAnimationFrame(() => window.scrollTo({ top: y, behavior: "instant" })) : 0;
    const aoClicar = () => guardar(window.scrollY);
    document.addEventListener("click", aoClicar, true);
    return () => {
      cancelAnimationFrame(quadro);
      document.removeEventListener("click", aoClicar, true);
    };
  }, [tela, url]);
  return null;
}
