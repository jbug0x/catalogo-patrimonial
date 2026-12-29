"use client";

import { createContext, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Campo, classesBotao, cx, Input, Select } from "@/components/ui";
import { CONSERVACOES, STATUS, type DadosLote } from "@/lib/bens";
import type { EstadoForm } from "@/lib/formularios";
import { preencherEmLote } from "./actions";

type Opcao = { id: string; nome: string };
export type CampoLote = "setor" | "local" | "status" | "conservacao" | "temMonitor" | "semPatrimonio";

const Contexto = createContext<{ marcados: Set<string>; alternar: (id: string) => void } | null>(null);

const contar = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "bem" : "bens"}`;

/**
 * Envolve uma lista de bens e permite marcar vários para preencher de uma vez.
 * A seleção continua ao trocar de página; `key` diferente (outro filtro) recomeça do zero.
 */
export function SelecaoLote({
  idsDaPagina,
  idsDeTodos,
  setores,
  locais,
  campos = ["setor", "local", "status", "conservacao", "temMonitor", "semPatrimonio"],
  children,
}: {
  idsDaPagina: string[];
  idsDeTodos: string[];
  setores: Opcao[];
  locais: Opcao[];
  /** Campos oferecidos, em ordem. */
  campos?: CampoLote[];
  children: ReactNode;
}) {
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [aberto, setAberto] = useState(false);
  const [resultado, setResultado] = useState<EstadoForm>({});
  const [salvando, iniciar] = useTransition();
  const painel = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (aberto) painel.current?.querySelector("select")?.focus();
  }, [aberto]);

  const mudar = (ids: Set<string>) => {
    setMarcados(ids);
    setResultado({});
    if (!ids.size) setAberto(false);
  };
  const alternar = (id: string) => {
    const novo = new Set(marcados);
    if (!novo.delete(id)) novo.add(id);
    mudar(novo);
  };
  const paginaToda = idsDaPagina.length > 0 && idsDaPagina.every((id) => marcados.has(id));
  const algum = idsDaPagina.some((id) => marcados.has(id));

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const txt = (k: string) => String(f.get(k) ?? "");
    const dados: DadosLote = {
      ids: [...marcados],
      setorId: txt("setorId"),
      localId: txt("localId"),
      conservacao: txt("conservacao") as DadosLote["conservacao"],
      status: txt("status") as DadosLote["status"],
      temMonitor: txt("temMonitor") as DadosLote["temMonitor"],
      semPatrimonio: txt("semPatrimonio") === "sim",
      motivo: txt("motivo"),
      soVazios: f.get("substituir") !== "on",
    };
    iniciar(async () => {
      const r = await preencherEmLote(dados);
      if (r.sucesso) mudar(new Set());
      setResultado(r);
    });
  }

  const menu: Record<CampoLote, ReactNode> = {
    setor: <Menu key="setor" nome="setorId" rotulo="Setor" opcoes={setores.map((s) => [s.id, s.nome])} />,
    local: <Menu key="local" nome="localId" rotulo="Local (andar, sala)" opcoes={locais.map((l) => [l.id, l.nome])} />,
    status: (
      <Menu
        key="status"
        nome="status"
        rotulo="Status"
        dica="Troca o status de todos os marcados."
        opcoes={STATUS.map((s) => [s.valor, s.rotulo])}
      />
    ),
    conservacao: (
      <Menu key="cons" nome="conservacao" rotulo="Estado de conservação" opcoes={CONSERVACOES.map((c) => [c.valor, c.rotulo])} />
    ),
    temMonitor: (
      <Menu
        key="mon"
        nome="temMonitor"
        rotulo="Tem monitor secundário?"
        dica="Só muda computadores que ainda não têm o número de um monitor."
        opcoes={[
          ["nao", "Não"],
          ["sim", "Sim, com patrimônio próprio"],
          ["mesmo", "Sim, com o mesmo patrimônio do computador"],
          ["sem", "Sim, sem patrimônio (sem plaqueta)"],
        ]}
      />
    ),
    semPatrimonio: (
      <Menu
        key="pat"
        nome="semPatrimonio"
        rotulo="Patrimônio"
        dica="Só marca os bens que estão sem número."
        opcoes={[["sim", "Não tem patrimônio"]]}
      />
    ),
  };
  const temLugar = campos.includes("setor") || campos.includes("local");

  return (
    <Contexto value={{ marcados, alternar }}>
      <div className={cx("mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 px-3 text-sm text-slate-700", !idsDaPagina.length && "hidden")}>
        <label className="flex cursor-pointer items-center gap-2 py-1">
          <input
            type="checkbox"
            className="size-5 accent-blue-700 lg:size-4"
            checked={paginaToda}
            ref={(el) => {
              if (el) el.indeterminate = algum && !paginaToda;
            }}
            disabled={salvando}
            onChange={() => {
              const novo = new Set(marcados);
              idsDaPagina.forEach((id) => (paginaToda ? novo.delete(id) : novo.add(id)));
              mudar(novo);
            }}
          />
          Marcar esta página
        </label>
        {idsDeTodos.length > idsDaPagina.length && marcados.size < idsDeTodos.length && (
          <button type="button" disabled={salvando} onClick={() => mudar(new Set(idsDeTodos))} className="py-1 text-blue-700 underline">
            Marcar todos os {idsDeTodos.length.toLocaleString("pt-BR")}
          </button>
        )}
      </div>

      {resultado.sucesso && (
        <p role="status" className="mb-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {resultado.sucesso}
        </p>
      )}

      {children}

      {/* No celular a barra é fixa acima do menu; este espaço evita que ela cubra o fim da lista. */}
      {marcados.size > 0 && <div className="h-16 sm:hidden" />}
      {marcados.size > 0 && (
        <div className="fixed inset-x-4 bottom-20 z-[6] rounded-xl border border-slate-300 bg-superficie p-3 shadow-lg sm:sticky sm:inset-x-auto sm:bottom-4 sm:mt-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="flex-1 text-sm font-semibold text-slate-900" aria-live="polite">
              {contar(marcados.size)} {marcados.size === 1 ? "marcado" : "marcados"}
            </p>
            <button type="button" disabled={salvando} onClick={() => mudar(new Set())} className={classesBotao("fantasma", true)}>
              Desmarcar
            </button>
            {!aberto && (
              <button type="button" onClick={() => setAberto(true)} className={classesBotao("primario", true)}>
                Preencher
              </button>
            )}
          </div>

          {aberto && (
            <form ref={painel} onSubmit={enviar} className="mt-3 max-h-[60dvh] space-y-3 overflow-y-auto border-t border-slate-200 pt-3">
              <div className={cx("grid gap-3", campos.length > 1 && "grid-cols-2")}>{campos.map((c) => menu[c])}</div>
              {temLugar && (
                <Campo rotulo="Motivo" htmlFor="lote-motivo" dica="Vai para o histórico de cada bem que mudar de setor ou local.">
                  <Input id="lote-motivo" name="motivo" defaultValue="Preenchimento em lote" maxLength={500} />
                </Campo>
              )}
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="checkbox" name="substituir" className="mt-0.5 size-4 shrink-0" />
                <span>
                  Substituir também o que já está preenchido.{" "}
                  <span className="text-slate-600">Desmarcado, só completa o que está em branco.</span>
                </span>
              </label>
              {resultado.erro && (
                <p role="alert" className="text-sm text-red-700">
                  {resultado.erro}
                </p>
              )}
              <div className="flex gap-2">
                <button type="submit" disabled={salvando} className={cx(classesBotao("primario"), "flex-1 sm:flex-none")}>
                  {salvando ? "Preenchendo…" : `Aplicar a ${contar(marcados.size)}`}
                </button>
                <button type="button" disabled={salvando} onClick={() => setAberto(false)} className={classesBotao("secundario")}>
                  Fechar
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </Contexto>
  );
}

function Menu({ nome, rotulo, dica, opcoes }: { nome: string; rotulo: string; dica?: string; opcoes: [string, string][] }) {
  return (
    <Campo rotulo={rotulo} htmlFor={`lote-${nome}`} dica={dica}>
      <Select id={`lote-${nome}`} name={nome} defaultValue="">
        <option value="">(não mexer)</option>
        {opcoes.map(([valor, texto]) => (
          <option key={valor} value={valor}>
            {texto}
          </option>
        ))}
      </Select>
    </Campo>
  );
}

/** Caixa de marcar de um bem. Fora de uma `SelecaoLote`, não aparece. */
export function MarcarBem({ id, rotulo }: { id: string; rotulo: string }) {
  const selecao = useContext(Contexto);
  if (!selecao) return null;
  return (
    <label className="flex cursor-pointer items-center py-4 pr-1 pl-3">
      <input
        type="checkbox"
        className="size-5 accent-blue-700 lg:size-4"
        checked={selecao.marcados.has(id)}
        onChange={() => selecao.alternar(id)}
        aria-label={`Marcar ${rotulo}`}
      />
    </label>
  );
}
