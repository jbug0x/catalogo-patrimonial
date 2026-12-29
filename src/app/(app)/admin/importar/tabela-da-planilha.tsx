"use client";

import { useId } from "react";
import { Campo, cx, Input, Selo } from "@/components/ui";
import { CAMPOS, letraDaColuna, type Campo as CampoBem, type ConfigTabela } from "@/lib/importacao/campos";
import type { TabelaDetectada } from "@/lib/importacao/tabelas";

export type Cadastros = { categorias: string[]; setores: string[]; locais: string[]; origens: { id: string; nome: string }[] };

const FIXOS = [
  { campo: "categoria", rotulo: "Categoria", lista: "categorias" },
  { campo: "descricao", rotulo: "Descrição", lista: null },
  { campo: "setor", rotulo: "Setor", lista: "setores" },
  { campo: "local", rotulo: "Local", lista: "locais" },
] as const;

const classeSelect =
  "w-full rounded-md border px-2 py-1.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20";

/** Uma tabela do arquivo: marcar para importar, dizer o que é cada coluna e completar o que falta. */
export function TabelaDaPlanilha({
  tabela,
  config,
  marcada,
  importadaEm,
  erro,
  cadastros,
  aoMarcar,
  aoMudar,
}: {
  tabela: TabelaDetectada;
  config: ConfigTabela;
  marcada: boolean;
  importadaEm?: string;
  erro?: string;
  cadastros: Cadastros;
  aoMarcar: (marcada: boolean) => void;
  aoMudar: (config: ConfigTabela) => void;
}) {
  const id = useId();
  const usados = Object.values(config.colunas);
  const semColuna = FIXOS.filter((f) => !usados.includes(f.campo));
  const intervalo = `${letraDaColuna(config.colInicio)}${config.linhaCabecalho}:${letraDaColuna(config.colFim)}${config.linhaFim}`;

  function mapear(coluna: number, campo: string) {
    const colunas = { ...config.colunas };
    if (campo) colunas[coluna] = campo as CampoBem;
    else delete colunas[coluna];
    aoMudar({ ...config, colunas });
  }

  return (
    <div className={cx("rounded-lg border", marcada ? "border-blue-300" : "border-slate-200")}>
      <label className={cx("flex items-center gap-3 px-3 py-2.5", importadaEm ? "opacity-70" : "cursor-pointer")}>
        <input
          type="checkbox"
          checked={marcada}
          disabled={!!importadaEm}
          onChange={(e) => aoMarcar(e.target.checked)}
          className="size-5 shrink-0 accent-blue-700"
        />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900">
            {tabela.linhas} {tabela.linhas === 1 ? "linha" : "linhas"}, {tabela.colunas.length} colunas
          </span>
          <span className="block truncate text-xs text-slate-600">
            {intervalo} · {tabela.colunas.map((c) => c.titulo || `Coluna ${c.letra}`).join(", ")}
          </span>
          {importadaEm && <Selo cor="verde">Já importada em {new Date(importadaEm).toLocaleDateString("pt-BR")}</Selo>}
        </span>
      </label>

      {marcada && (
        <div className="space-y-4 border-t border-slate-200 p-3">
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 align-top">
                <tr>
                  {tabela.colunas.map((c) => {
                    const campo = config.colunas[c.indice] ?? "";
                    const titulo = c.titulo || `Coluna ${c.letra}`;
                    return (
                      <th key={c.indice} className="min-w-44 p-2 font-normal">
                        <span className="block truncate font-semibold text-slate-900" title={titulo}>
                          {titulo}
                        </span>
                        <span className="mb-1.5 block text-xs text-slate-600">
                          {c.preenchidas} de {tabela.linhas} preenchidas
                        </span>
                        <select
                          aria-label={`O que é a coluna ${titulo}`}
                          value={campo}
                          onChange={(e) => mapear(c.indice, e.target.value)}
                          className={cx(
                            classeSelect,
                            campo ? "border-blue-300 bg-blue-50 text-blue-900" : "border-slate-300 bg-superficie text-slate-600",
                          )}
                        >
                          <option value="">Não importar</option>
                          {CAMPOS.map((x) => (
                            <option key={x.valor} value={x.valor}>
                              {x.rotulo}
                            </option>
                          ))}
                        </select>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {tabela.amostra.map((l) => (
                  <tr key={l.linha}>
                    {tabela.colunas.map((c) => (
                      <td
                        key={c.indice}
                        title={l.valores[c.indice]}
                        className={cx(
                          "max-w-56 truncate px-2 py-1.5",
                          config.colunas[c.indice] ? "text-slate-900" : "text-slate-400",
                        )}
                      >
                        {l.valores[c.indice] || "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {erro && (
            <p role="alert" className="text-sm text-red-700">
              {erro}
            </p>
          )}

          <div>
            <h4 className="text-sm font-semibold text-slate-900">O que a tabela não diz</h4>
            <p className="mb-3 text-xs text-slate-600">
              O que você escrever aqui vale para todas as linhas desta tabela. Em branco, o campo fica vazio no bem.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {semColuna.map((f) => (
                <Campo key={f.campo} rotulo={f.rotulo} htmlFor={`${id}-${f.campo}`}>
                  <Input
                    id={`${id}-${f.campo}`}
                    list={f.lista ? `${id}-lista-${f.campo}` : undefined}
                    maxLength={120}
                    value={config.fixos[f.campo]}
                    onChange={(e) => aoMudar({ ...config, fixos: { ...config.fixos, [f.campo]: e.target.value } })}
                  />
                  {f.lista && (
                    <datalist id={`${id}-lista-${f.campo}`}>
                      {cadastros[f.lista].map((n) => (
                        <option key={n} value={n} />
                      ))}
                    </datalist>
                  )}
                  {f.campo === "categoria" && !config.fixos.categoria.trim() && (
                    <label className="flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={config.categoriaAutomatica}
                        onChange={(e) => aoMudar({ ...config, categoriaAutomatica: e.target.checked })}
                        className="size-4 accent-blue-700"
                      />
                      Descobrir pela descrição de cada bem
                    </label>
                  )}
                </Campo>
              ))}
              <Campo rotulo="Origem dos bens" htmlFor={`${id}-origem`}>
                <select
                  id={`${id}-origem`}
                  value={config.origemId}
                  onChange={(e) => aoMudar({ ...config, origemId: e.target.value })}
                  className="block w-full rounded-lg border border-slate-300 bg-superficie px-3 py-2.5 pr-8 text-base"
                >
                  {cadastros.origens.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nome}
                    </option>
                  ))}
                </select>
              </Campo>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
