import type { CSSProperties } from "react";

/** Linha em degraus que ocupa toda a altura que sobrar no quadro. */
export function Degraus({ valores }: { valores: number[] }) {
  const teto = Math.max(4, Math.ceil(Math.max(...valores) / 2) * 2);
  const y = (n: number) => 100 - (n / teto) * 96;
  const ultimo = valores.length - 1;
  const linha = valores.slice(0, -1).map((n, i) => `${i ? "L" : "M"}${i} ${y(n)}H${i + 1}`);
  return (
    <div className="flex min-h-28 flex-1 gap-2 text-[11px] text-slate-600" role="img" aria-label={`Movimentações por semana, da mais antiga à atual: ${valores.join(", ")}`}>
      {/* Fora do fluxo: dentro dele, a proporção do desenho esticaria o quadro. */}
      <div className="relative flex-1">
      <svg viewBox={`0 0 ${valores.length} 100`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
        {[0, teto / 2, teto].map((n) => (
          <path key={n} d={`M0 ${y(n)}H${valores.length}`} className="stroke-slate-300" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
        ))}
        <path d={`${linha.join("")}V${y(valores[ultimo])}`} fill="none" className="stroke-slate-500" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        <rect x={ultimo} y={y(valores[ultimo])} width={1} height={100 - y(valores[ultimo])} className="fill-blue-200" />
        <path d={`M${ultimo} ${y(valores[ultimo])}h1`} className="stroke-blue-700" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
      </div>
      <div aria-hidden className="flex flex-col justify-between leading-none tabular-nums">
        <span>{teto}</span>
        <span>{teto / 2}</span>
        <span>0</span>
      </div>
    </div>
  );
}

/** Uma marca por bem (ou por grupo de bens), pintada pela situação. */
export function Marcas({ partes, porMarca }: { partes: { cor: string; n: number }[]; porMarca: number }) {
  const total = partes.reduce((s, p) => s + p.n, 0);
  // Poucos bens dariam meia dúzia de pontos perdidos num quadro grande: viram uma barra cheia.
  if (total < 120) {
    return (
      <div aria-hidden className="flex h-4 gap-0.5">
        {partes.filter((p) => p.n).map((p) => (
          <span key={p.cor} className={`min-w-1.5 rounded-xs ${p.cor}`} style={{ flex: `${p.n} 1 0` }} />
        ))}
      </div>
    );
  }
  const marcas = partes.flatMap((p) => Array.from({ length: Math.ceil(p.n / porMarca) }, (_, i) => <i key={`${p.cor}${i}`} className={`aspect-square rounded-[1px] ${p.cor}`} />));
  // Enche por coluna, com o número de linhas calculado: o desenho fecha na largura toda.
  const linhas = { "--linhas": Math.ceil(marcas.length / 36), "--linhas-sm": Math.ceil(marcas.length / 72) } as CSSProperties;
  return (
    <div
      aria-hidden
      style={linhas}
      className="grid auto-cols-fr grid-flow-col grid-rows-[repeat(var(--linhas),auto)] gap-[3px] sm:grid-rows-[repeat(var(--linhas-sm),auto)]"
    >
      {marcas}
    </div>
  );
}
