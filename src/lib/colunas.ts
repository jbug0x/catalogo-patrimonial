/**
 * Divide quadros em duas colunas de altura parecida: cada um vai para a que estiver mais baixa,
 * na ordem dada. `esquerda` e `direita` são as alturas do que já é fixo em cada coluna.
 */
export function distribuir<T extends { altura: number }>(quadros: T[], esquerda: number, direita: number) {
  const colunas = { esquerda: [] as T[], direita: [] as T[] };
  for (const q of quadros) {
    if (esquerda <= direita) {
      colunas.esquerda.push(q);
      esquerda += q.altura;
    } else {
      colunas.direita.push(q);
      direita += q.altura;
    }
  }
  return colunas;
}

/**
 * Reparte quadros soltos em duas colunas, começando pelos mais altos, que são os difíceis de
 * encaixar. Dentro de cada coluna fica a ordem original.
 */
export function equilibrar<T extends { altura: number }>(quadros: T[]) {
  const { esquerda, direita } = distribuir([...quadros].sort((a, b) => b.altura - a.altura), 0, 0);
  const naOrdem = (l: T[]) => quadros.filter((q) => l.includes(q));
  return [naOrdem(esquerda), naOrdem(direita)].filter((l) => l.length > 0);
}
