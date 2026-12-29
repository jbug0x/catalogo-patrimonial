"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cx } from "@/components/ui";
import type { BemComNumero, ResultadoBusca } from "@/lib/busca-numero";
import { conferirNumero, type Conferencia, type FormatoNumero } from "@/lib/regras";

const MINIMO = 3;

/** Consulta o número enquanto se digita; só devolve o resultado do valor atual. */
function useBuscaNumero(valor: string, ignorar: string[]) {
  const [achado, setAchado] = useState<{ q: string; r: ResultadoBusca } | null>(null);
  const q = valor.trim();
  const ids = ignorar.join(",");
  useEffect(() => {
    if (q.length < MINIMO) return;
    const cancelar = new AbortController();
    const espera = setTimeout(async () => {
      try {
        const sp = new URLSearchParams({ q });
        for (const id of ids.split(",").filter(Boolean)) sp.append("ignorar", id);
        const resposta = await fetch(`/api/numeros?${sp}`, { signal: cancelar.signal });
        if (resposta.ok) setAchado({ q, r: await resposta.json() });
      } catch {
        // Sem rede ou digitação continuou: o aviso é só uma ajuda, salvar não depende dele.
      }
    }, 300);
    return () => {
      clearTimeout(espera);
      cancelar.abort();
    };
  }, [q, ids]);
  return achado?.q === q ? achado.r : null;
}

function LinkBem({ id, children }: { id: string; children: ReactNode }) {
  // Em outra aba, para não perder o que já foi digitado.
  return (
    <a href={`/bens/${id}`} target="_blank" rel="noreferrer" className="font-medium underline">
      {children}
    </a>
  );
}

const Computadores = ({ lista }: { lista: { id: string; nome: string }[] }) =>
  lista.map((p, i) => (
    <span key={p.id}>
      {i > 0 && ", "}
      <LinkBem id={p.id}>{p.nome}</LinkBem>
    </span>
  ));

const detalhes = (b: BemComNumero) => [b.descricao, b.categoria, b.local].filter(Boolean).join(" · ");

function Caixa({ cor, children }: { cor: "alerta" | "ok" | "neutra"; children: ReactNode }) {
  return (
    <div
      className={cx(
        "space-y-1 rounded-lg px-3 py-2 text-sm break-words",
        cor === "alerta" ? "bg-amber-50 text-amber-950" : cor === "ok" ? "bg-emerald-50 text-emerald-900" : "bg-slate-50 text-slate-700",
      )}
    >
      {children}
    </div>
  );
}

/** Embaixo do nº de patrimônio: bens que já usam o número, e os parecidos. */
export function AvisoPatrimonio({ valor, ignorar, ehMonitor }: { valor: string; ignorar: string[]; ehMonitor: boolean }) {
  const r = useBuscaNumero(valor, ignorar);
  const exatos = r?.bens.filter((b) => b.exato) ?? [];
  const parecidos = r?.bens.filter((b) => !b.exato) ?? [];
  return (
    <div aria-live="polite" className="space-y-2">
      {exatos.map((b) => (
        <Caixa key={b.id} cor={ehMonitor && b.dividePatrimonio ? "neutra" : "alerta"}>
          <p>
            {ehMonitor && b.dividePatrimonio ? "Mesmo patrimônio do computador " : "Este número já está em "}
            <LinkBem id={b.id}>{b.codigo}</LinkBem>: {detalhes(b)}.
          </p>
          {b.usadoPor.length > 0 && (
            <p>
              É monitor de <Computadores lista={b.usadoPor} />.
            </p>
          )}
        </Caixa>
      ))}
      {r && r.citadoPor.length > 0 && (
        <Caixa cor={ehMonitor ? "neutra" : "alerta"}>
          Informado como monitor de <Computadores lista={r.citadoPor} />.{ehMonitor && " Ao salvar, fica ligado a ele."}
        </Caixa>
      )}
      {exatos.length === 0 && parecidos.length > 0 && (
        <Caixa cor="neutra">
          <p className="text-xs text-slate-600">Já cadastrados com esses dígitos:</p>
          <ul className="space-y-0.5">
            {parecidos.map((b) => (
              <li key={b.id}>
                <LinkBem id={b.id}>{b.numero ?? b.codigo}</LinkBem> · {detalhes(b)}
              </li>
            ))}
          </ul>
        </Caixa>
      )}
    </div>
  );
}

export const textoForaDoPadrao = (c: Conferencia) => (c.detalhe ? `Fora do padrão: ${c.detalhe}` : "Fora do padrão");

/** Formato de um número dos campos que aceitam vários. Só avisa: dá para salvar do mesmo jeito. */
export function AvisoFormato({
  valor,
  origemId,
  formatos,
  aoCorrigir,
}: {
  valor: string;
  origemId: string;
  formatos: FormatoNumero[];
  aoCorrigir: (numero: string) => void;
}) {
  const conferencia = conferirNumero(valor, origemId, formatos);
  const { ok, formato, sugestao } = conferencia;
  if (ok) {
    if (!formato) return null;
    return (
      <p className="text-xs break-all text-slate-600">
        {valor}: {formato}
      </p>
    );
  }
  return (
    <Caixa cor="alerta">
      {valor}: {textoForaDoPadrao(conferencia)}.
      {sugestao && (
        <button type="button" onClick={() => aoCorrigir(sugestao)} className="ml-1 font-medium underline">
          Usar {sugestao}
        </button>
      )}
    </Caixa>
  );
}

/** Embaixo do patrimônio do monitor: se existe, se já é de outro computador, e sugestões para escolher. */
export function AvisoMonitor({
  valor,
  numeroDoPc,
  ignorar,
  aoEscolher,
}: {
  valor: string;
  /** Patrimônio do computador que está sendo editado. */
  numeroDoPc: string;
  ignorar: string[];
  aoEscolher: (numero: string) => void;
}) {
  const r = useBuscaNumero(valor, ignorar);
  if (valor === numeroDoPc.trim()) {
    return (
      <Caixa cor="alerta">
        {valor} é o número deste computador. Se o monitor usa o mesmo, escolha “Sim, com o mesmo patrimônio do computador”.
      </Caixa>
    );
  }
  if (!r) return null;
  const exatos = r.bens.filter((b) => b.exato);
  const monitores = exatos.filter((b) => b.tipo === "monitor");
  const sugestoes = r.bens.filter((b) => !b.exato && b.tipo === "monitor");
  const citado = r.citadoPor.length > 0 && (
    <Caixa cor="alerta">
      {valor} já foi informado como monitor de <Computadores lista={r.citadoPor} />.
    </Caixa>
  );

  return (
    <>
      {monitores.map((b) => (
        <Caixa key={b.id} cor={b.usadoPor.length || monitores.length > 1 ? "alerta" : "ok"}>
          <p>
            <LinkBem id={b.id}>{b.numero ?? b.codigo}</LinkBem>: {detalhes(b)}.
          </p>
          {b.usadoPor.length > 0 ? (
            <p>
              <b className="font-medium">Já está ligado a</b> <Computadores lista={b.usadoPor} />. Se salvar assim, fica nos dois e vira pendência.
            </p>
          ) : monitores.length > 1 ? (
            <p>Há {monitores.length} monitores com este número. Use o código do bem para dizer qual é.</p>
          ) : (
            <p>Não está ligado a outro computador.</p>
          )}
        </Caixa>
      ))}
      {monitores.length === 0 &&
        exatos.map((b) => (
          <Caixa key={b.id} cor="alerta">
            {valor} não é de um monitor: está em <LinkBem id={b.id}>{b.codigo}</LinkBem>, {detalhes(b)}.
          </Caixa>
        ))}
      {citado}
      {exatos.length === 0 && sugestoes.length > 0 && (
        <Caixa cor="neutra">
          <p className="text-xs text-slate-600">Monitores com esses dígitos (clique para usar):</p>
          <ul>
            {sugestoes.map((b) => (
              <li key={b.id}>
                <button type="button" onClick={() => aoEscolher(b.numero ?? b.codigo)} className="w-full rounded py-1 text-left hover:bg-slate-100">
                  <span className="font-medium text-blue-700 underline">{b.numero ?? b.codigo}</span> · {detalhes(b)}
                  {b.usadoPor.length > 0 && <span className="text-amber-800"> · já ligado a {b.usadoPor.map((p) => p.nome).join(", ")}</span>}
                </button>
              </li>
            ))}
          </ul>
        </Caixa>
      )}
      {exatos.length === 0 && sugestoes.length === 0 && !citado && (
        <Caixa cor="neutra">Nenhum monitor cadastrado com {valor}.</Caixa>
      )}
    </>
  );
}
