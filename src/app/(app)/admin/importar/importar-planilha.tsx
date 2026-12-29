"use client";

import { useRef, useState, useTransition } from "react";
import { Cartao, classesBotao, cx, Selo } from "@/components/ui";
import { esquemaTabela, type ConfigTabela } from "@/lib/importacao/campos";
import type { TabelaDetectada } from "@/lib/importacao/tabelas";
import { abrirArquivo, confirmarImportacao, preverImportacao, relerAba, type ArquivoAberto, type Previa } from "./actions";
import { PreviaImportacao } from "./previa-importacao";
import { TabelaDaPlanilha, type Cadastros } from "./tabela-da-planilha";

type Escolha = { marcada: boolean; config: ConfigTabela };
type Tarefa = "abrindo" | "relendo" | "prevendo" | "gravando";

const PASSOS = ["Arquivo", "Tabelas e colunas", "Conferir e importar"];

const escolhasIniciais = (tabelas: TabelaDetectada[], jaImportadas: Record<string, string>) =>
  Object.fromEntries(tabelas.map((t) => [t.id, { marcada: t.sugerida && !jaImportadas[t.id], config: t.config }]));

export function ImportarPlanilha({ cadastros }: { cadastros: Cadastros }) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [aberto, setAberto] = useState<ArquivoAberto | null>(null);
  const [escolhas, setEscolhas] = useState<Record<string, Escolha>>({});
  const [pularExistentes, setPularExistentes] = useState(true);
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [erroDaAba, setErroDaAba] = useState<Record<string, string>>({});
  const [tarefa, setTarefa] = useState<Tarefa | null>(null);
  const [ocupado, iniciar] = useTransition();
  const topo = useRef<HTMLDivElement>(null);

  const passo = previa ? 2 : aberto ? 1 : 0;
  const tabelas = aberto?.abas.flatMap((a) => a.tabelas) ?? [];
  const marcadas = tabelas.filter((t) => escolhas[t.id]?.marcada);
  const erros = new Map(
    marcadas.flatMap((t) => {
      const r = esquemaTabela.safeParse(escolhas[t.id].config);
      return r.success ? [] : [[t.id, r.error.issues[0].message] as const];
    }),
  );

  function executar(qual: Tarefa, fazer: () => Promise<void>) {
    setTarefa(qual);
    setErro(null);
    iniciar(async () => {
      try {
        await fazer();
      } catch (e) {
        // O redirect do servidor também passa por aqui: quem trata é o Next.
        if (e && typeof e === "object" && "digest" in e && String(e.digest).startsWith("NEXT_")) throw e;
        setErro("Não consegui falar com o servidor. Tente de novo.");
      }
    });
  }

  function formulario(extra: Record<string, string> = {}) {
    const dados = new FormData();
    dados.set("arquivo", arquivo!);
    for (const [k, v] of Object.entries(extra)) dados.set(k, v);
    return dados;
  }
  const comConfig = () =>
    formulario({
      hash: aberto!.hash,
      config: JSON.stringify({ tabelas: marcadas.map((t) => escolhas[t.id].config), pularExistentes }),
    });

  function escolherArquivo(f: File | null) {
    setArquivo(f);
    setAberto(null);
    setPrevia(null);
    setErro(null);
    setErroDaAba({});
    if (!f) return;
    executar("abrindo", async () => {
      const dados = new FormData();
      dados.set("arquivo", f);
      const r = await abrirArquivo(dados);
      if ("erro" in r) return setErro(r.erro);
      setEscolhas(escolhasIniciais(r.abas.flatMap((a) => a.tabelas), r.jaImportadas));
      setAberto(r);
    });
  }

  function reler(aba: string, linha: string) {
    executar("relendo", async () => {
      const r = await relerAba(formulario({ aba, linha }));
      if ("erro" in r) return setErroDaAba((e) => ({ ...e, [aba]: r.erro }));
      setErroDaAba((e) => ({ ...e, [aba]: "" }));
      setAberto((a) => a && { ...a, abas: a.abas.map((x) => (x.aba === aba ? { ...x, tabelas: r.tabelas } : x)) });
      setEscolhas((e) => ({ ...e, ...escolhasIniciais(r.tabelas, aberto!.jaImportadas) }));
    });
  }

  function prever() {
    executar("prevendo", async () => {
      const r = await preverImportacao(comConfig());
      if ("erro" in r) return setErro(r.erro);
      setPrevia(r);
      topo.current?.scrollIntoView();
    });
  }

  function gravar() {
    executar("gravando", async () => {
      const r = await confirmarImportacao(comConfig());
      if (r?.erro) setErro(r.erro);
    });
  }

  const mudar = (id: string, parte: Partial<Escolha>) => setEscolhas((e) => ({ ...e, [id]: { ...e[id], ...parte } }));
  const linhasMarcadas = marcadas.reduce((s, t) => s + t.linhas, 0);
  const mensagemDeErro = erro && !ocupado && (
    <p role="alert" className="text-sm text-red-700">
      {erro}
    </p>
  );

  return (
    <div ref={topo} className="scroll-mt-20 space-y-2">
      <ol className="grid grid-cols-3 gap-2 text-sm">
        {PASSOS.map((nome, i) => (
          <li
            key={nome}
            aria-current={i === passo ? "step" : undefined}
            className={cx("border-t-2 pt-2 pb-1", i === passo ? "border-blue-700 font-medium text-slate-900" : i < passo ? "border-slate-400" : "border-slate-200 text-slate-600")}
          >
            {nome}
          </li>
        ))}
      </ol>

      {!previa && (
        <Cartao>
          <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="arquivo">
            Planilha (.xlsx)
          </label>
          <input
            id="arquivo"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            disabled={ocupado}
            onChange={(e) => escolherArquivo(e.target.files?.[0] ?? null)}
            className="block w-full text-sm file:mr-3 file:rounded-lg file:border file:border-solid file:border-slate-300 file:bg-superficie file:px-4 file:py-2 file:font-semibold file:text-slate-800"
          />
          <p className="mt-2 text-xs text-slate-600">Nada é gravado antes de você conferir e confirmar no fim.</p>
          {ocupado && tarefa === "abrindo" && <p className="mt-3 text-sm text-slate-600">Procurando as tabelas…</p>}
          {!aberto && <div className="mt-3 empty:hidden">{mensagemDeErro}</div>}
        </Cartao>
      )}

      {aberto && !previa && (
        <>
          <p className="text-sm text-slate-600">
            Marque as tabelas que quer importar e confira o que é cada coluna. O sistema já sugeriu pelos títulos.
          </p>
          {aberto.abas.map((a) => (
            <Cartao key={a.aba} className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900">{a.aba}</h2>
                {a.oculta && <Selo>Aba oculta</Selo>}
                {a.tabelas.length > 1 && <Selo cor="azul">{a.tabelas.length} tabelas</Selo>}
              </div>
              {a.tabelas.length === 0 && <p className="text-sm text-slate-600">Nenhuma tabela reconhecida nesta aba.</p>}
              {a.tabelas.map((t) => (
                <TabelaDaPlanilha
                  key={t.id}
                  tabela={t}
                  config={escolhas[t.id].config}
                  marcada={escolhas[t.id].marcada}
                  importadaEm={aberto.jaImportadas[t.id]}
                  erro={erros.get(t.id)}
                  cadastros={cadastros}
                  aoMarcar={(marcada) => mudar(t.id, { marcada })}
                  aoMudar={(config) => mudar(t.id, { config })}
                />
              ))}
              <details className="text-sm">
                <summary className="cursor-pointer text-blue-700">A tabela não ficou certa?</summary>
                <form
                  className="mt-2 flex flex-wrap items-center gap-2 text-slate-700"
                  onSubmit={(e) => {
                    e.preventDefault();
                    reler(a.aba, String(new FormData(e.currentTarget).get("linha")));
                  }}
                >
                  <label htmlFor={`linha-${a.aba}`}>Os títulos das colunas estão na linha</label>
                  <input
                    id={`linha-${a.aba}`}
                    name="linha"
                    type="number"
                    min={1}
                    required
                    defaultValue={a.tabelas[0]?.config.linhaCabecalho ?? 1}
                    className="w-20 rounded-lg border border-slate-300 px-2 py-1.5"
                  />
                  <button type="submit" disabled={ocupado} className={classesBotao("secundario", true)}>
                    Usar esta linha
                  </button>
                  <button type="button" disabled={ocupado} onClick={() => reler(a.aba, "")} className={classesBotao("fantasma", true)}>
                    Voltar ao automático
                  </button>
                </form>
                {erroDaAba[a.aba] && (
                  <p role="alert" className="mt-2 text-sm text-red-700">
                    {erroDaAba[a.aba]}
                  </p>
                )}
              </details>
            </Cartao>
          ))}

          <Cartao className="space-y-3">
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={pularExistentes}
                onChange={(e) => setPularExistentes(e.target.checked)}
                className="mt-0.5 size-4 shrink-0 accent-blue-700"
              />
              <span>
                Não importar bens que já estão no sistema
                <span className="block text-xs text-slate-600">
                  Compara o nº de patrimônio e, se não houver, o nº de série. Hoje há {aberto.bensNoBanco} bens cadastrados; a
                  importação não altera nenhum deles.
                </span>
              </span>
            </label>
            <button
              type="button"
              onClick={prever}
              disabled={ocupado || !marcadas.length || erros.size > 0}
              className={cx(classesBotao("primario"), "w-full sm:w-auto")}
            >
              {ocupado && tarefa === "prevendo" ? "Montando a prévia…" : "Ver como vai ficar"}
            </button>
            <p className="text-xs text-slate-600">
              {marcadas.length
                ? `${marcadas.length} ${marcadas.length === 1 ? "tabela marcada" : "tabelas marcadas"}, ${linhasMarcadas} linhas.`
                : "Marque pelo menos uma tabela."}
              {erros.size > 0 && " Corrija os avisos em vermelho para continuar."}
            </p>
            {mensagemDeErro}
          </Cartao>
        </>
      )}

      {previa && (
        <>
          <PreviaImportacao previa={previa} />
          <Cartao className="space-y-3">
            {previa.total === 0 && <p className="text-sm text-slate-700">Não há nenhum bem novo para importar.</p>}
            <div className="flex flex-col gap-2 sm:flex-row">
              <button type="button" onClick={gravar} disabled={ocupado || !previa.total} className={classesBotao("primario")}>
                {ocupado && tarefa === "gravando" ? "Importando…" : `Importar ${previa.total} ${previa.total === 1 ? "bem" : "bens"}`}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPrevia(null);
                  setErro(null);
                }}
                disabled={ocupado}
                className={classesBotao("secundario")}
              >
                Voltar e ajustar
              </button>
            </div>
            {mensagemDeErro}
          </Cartao>
        </>
      )}
    </div>
  );
}
