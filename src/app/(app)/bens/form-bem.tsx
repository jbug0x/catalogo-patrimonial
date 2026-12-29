"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Campo, Cartao, classesBotao, cx, Input, Select, Textarea } from "@/components/ui";
import type { TipoCategoria } from "@/db/schema";
import { CONSERVACOES, MAX_FOTOS, separarDigitados, STATUS, type DadosBem } from "@/lib/bens";
import { prepararImagem } from "@/lib/imagem";
import { ehMonitorSemNumero } from "@/lib/pendencias";
import { cobraSerie, conferirNumero, origemPadrao, type Regras } from "@/lib/regras";
import { prepararFotos, salvarBem, type ResultadoSalvar } from "./actions";
import { AvisoFormato, AvisoMonitor, AvisoPatrimonio, textoForaDoPadrao } from "./avisos-numero";

type FotoNoForm =
  | { tipo: "salva"; chave: string; chaveMiniatura: string; preview: string }
  | { tipo: "nova"; idLocal: string; arquivo: File; preview: string };

type Opcao = { id: string; nome: string };
type OpcaoCategoria = Opcao & { tipo: TipoCategoria };

/** Valores de partida de um bem novo (ex.: cadastrar o monitor de um computador). */
export type InicialBem = {
  numeroPrincipal?: string;
  semPatrimonio?: boolean;
  categoriaId?: string;
  localId?: string;
  setorId?: string;
  monitorDe?: DadosBem["monitorDe"];
};

export type BemParaEdicao = {
  id: string;
  numeroPrincipal: string;
  semPatrimonio: boolean;
  numerosSecundarios: string[];
  descricao: string;
  categoriaId: string | null;
  marca: string | null;
  modelo: string | null;
  numSerie: string | null;
  origemId: string;
  conservacao: DadosBem["conservacao"] | null;
  status: DadosBem["status"];
  observacao: string | null;
  computador: { nomeRede: string | null; licenca: string | null; guiche: string | null; temMonitor: boolean | null; monitorMesmoPatrimonio: boolean; monitorSemPatrimonio: boolean; monitores: string[] } | null;
  fotos: { chave: string; chaveMiniatura: string }[];
};

const CHAVE_ULTIMO_LOCAL = "patrimonio:ultimoLocal";

const semRepetir = (texto: string) => [...new Set(separarDigitados(texto))];
const trocarNumero = (texto: string, de: string, para: string) =>
  separarDigitados(texto).map((v) => (v === de ? para : v)).join("\n");

// crypto.randomUUID não existe em http:// pelo IP da rede.
let contadorFotos = 0;

export function FormBem({
  categorias,
  locais,
  setores,
  licencas,
  regras,
  bem,
  inicial,
  voltar,
}: {
  categorias: OpcaoCategoria[];
  locais: Opcao[];
  setores: Opcao[];
  licencas: string[];
  /** Origens que podem ser escolhidas e formatos aceitos nos números. */
  regras: Regras;
  bem?: BemParaEdicao;
  inicial?: InicialBem;
  /** Lista de Bens ou aba de Pendências de onde se veio. */
  voltar?: string;
}) {
  const [categoriaId, setCategoriaId] = useState(bem?.categoriaId ?? inicial?.categoriaId ?? "");
  const [origemId, setOrigemId] = useState(() => bem?.origemId ?? origemPadrao(regras.origens).id);
  const [principal, setPrincipal] = useState(bem?.numeroPrincipal ?? inicial?.numeroPrincipal ?? "");
  const [semPatrimonio, setSemPatrimonio] = useState(bem?.semPatrimonio ?? inicial?.semPatrimonio ?? false);
  const [localId, setLocalId] = useState(inicial?.localId ?? "");
  const [setorId, setSetorId] = useState(inicial?.setorId ?? "");
  const [temMonitor, setTemMonitor] = useState<"" | "sim" | "nao" | "mesmo" | "sem">(
    bem?.computador?.temMonitor == null ? "" : !bem.computador.temMonitor ? "nao" : bem.computador.monitorMesmoPatrimonio ? "mesmo" : bem.computador.monitorSemPatrimonio ? "sem" : "sim",
  );
  const [monitores, setMonitores] = useState(bem?.computador?.monitores.join("\n") ?? "");
  const [secundarios, setSecundarios] = useState(bem?.numerosSecundarios.join("\n") ?? "");
  const [observacao, setObservacao] = useState(bem?.observacao ?? "");
  const [fotos, setFotos] = useState<FotoNoForm[]>(
    () => bem?.fotos.map((f) => ({ tipo: "salva", ...f, preview: `/${f.chaveMiniatura}` })) ?? [],
  );
  const [erro, setErro] = useState<ResultadoSalvar | null>(null);
  const [fase, setFase] = useState<"ocioso" | "fotos" | "salvando">("ocioso");
  const [, startTransition] = useTransition();
  const urlsCriadas = useRef<string[]>([]);
  const caixaErro = useRef<HTMLDivElement>(null);

  // Bem novo: começa no último local/setor usados neste aparelho.
  useEffect(() => {
    if (bem || inicial?.monitorDe) return;
    try {
      const salvo = JSON.parse(localStorage.getItem(CHAVE_ULTIMO_LOCAL) ?? "null");
      /* eslint-disable react-hooks/set-state-in-effect -- localStorage só existe no navegador */
      if (locais.some((l) => l.id === salvo?.localId)) setLocalId(salvo.localId);
      if (setores.some((s) => s.id === salvo?.setorId)) setSetorId(salvo.setorId);
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {}
  }, [bem, inicial, locais, setores]);

  useEffect(() => () => urlsCriadas.current.forEach((u) => URL.revokeObjectURL(u)), []);

  // No celular o erro fica abaixo da dobra: rola até ele.
  useEffect(() => {
    if (erro?.erro) caixaErro.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [erro]);

  const tipo = categorias.find((c) => c.id === categoriaId)?.tipo;
  const ehPc = tipo === "computador";
  const conferencia = principal.trim() && !semPatrimonio ? conferirNumero(principal.trim(), origemId, regras.formatos) : null;
  // O próprio bem (e o computador do monitor que está sendo cadastrado) não é conflito.
  const ignorar = [bem?.id, inicial?.monitorDe?.computadorId].filter((x): x is string => !!x);
  const ocupado = fase !== "ocioso";

  function adicionarArquivos(lista: FileList | null) {
    if (!lista) return;
    const vagas = MAX_FOTOS - fotos.length;
    const novas = [...lista]
      .filter((a) => a.type.startsWith("image/") || a.type === "")
      .slice(0, vagas)
      .map((arquivo): FotoNoForm => {
        const preview = URL.createObjectURL(arquivo);
        urlsCriadas.current.push(preview);
        return { tipo: "nova", idLocal: `nova-${++contadorFotos}`, arquivo, preview };
      });
    if (lista.length > vagas) setErro({ erro: `No máximo ${MAX_FOTOS} fotos por bem.` });
    setFotos((atuais) => [...atuais, ...novas]);
  }

  /** Comprime e envia as fotos novas; devolve a lista já com as chaves de todas. */
  async function enviarFotosNovas(): Promise<FotoNoForm[]> {
    const novas = fotos.filter((f) => f.tipo === "nova");
    if (!novas.length) return fotos;
    const destinos = await prepararFotos(novas.length);
    const enviadas = new Map<string, FotoNoForm>();
    for (const [i, foto] of novas.entries()) {
      const { foto: jpeg, miniatura } = await prepararImagem(foto.arquivo);
      const destino = destinos[i];
      for (const [url, blob] of [
        [destino.foto.url, jpeg],
        [destino.miniatura.url, miniatura],
      ] as const) {
        const resposta = await fetch(url, { method: "PUT", body: blob, headers: { "Content-Type": "image/jpeg" } });
        if (!resposta.ok) throw new Error(`Falha ao enviar foto (${resposta.status}).`);
      }
      enviadas.set(foto.idLocal, { tipo: "salva", chave: destino.foto.chave, chaveMiniatura: destino.miniatura.chave, preview: foto.preview });
    }
    const resultado = fotos.map((f) => (f.tipo === "nova" ? enviadas.get(f.idLocal)! : f));
    setFotos(resultado); // se o salvamento falhar, não reenvia as mesmas fotos
    return resultado;
  }

  async function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (ocupado) return;
    const form = new FormData(evento.currentTarget);
    const txt = (k: string) => String(form.get(k) ?? "");
    setErro(null);

    let fotosFinais: FotoNoForm[];
    try {
      setFase("fotos");
      fotosFinais = await enviarFotosNovas();
    } catch (e) {
      setFase("ocioso");
      setErro({ erro: e instanceof Error ? e.message : "Falha ao enviar as fotos." });
      return;
    }

    const dados: DadosBem = {
      numeroPrincipal: semPatrimonio ? "" : principal,
      semPatrimonio,
      numerosSecundarios: secundarios,
      descricao: txt("descricao"),
      categoriaId,
      marca: txt("marca"),
      modelo: txt("modelo"),
      numSerie: txt("numSerie"),
      origemId,
      conservacao: txt("conservacao") as DadosBem["conservacao"],
      status: txt("status") as DadosBem["status"],
      localId: bem ? "" : localId,
      setorId: bem ? "" : setorId,
      observacao,
      computador: ehPc
        ? { nomeRede: txt("nomeRede"), licenca: txt("licenca"), guiche: txt("guiche"), temMonitor, monitores: temMonitor === "sim" || temMonitor === "" ? monitores : "" }
        : null,
      fotos: fotosFinais.flatMap((f) => (f.tipo === "salva" ? [{ chave: f.chave, chaveMiniatura: f.chaveMiniatura }] : [])),
      monitorDe: inicial?.monitorDe,
    };
    if (!bem && !inicial?.monitorDe) localStorage.setItem(CHAVE_ULTIMO_LOCAL, JSON.stringify({ localId, setorId }));

    setFase("salvando");
    startTransition(async () => {
      const r = await salvarBem(bem?.id ?? null, dados, voltar);
      if (r?.erro) setErro(r); // sucesso redireciona
      setFase("ocioso");
    });
  }

  // A observação estica, e fica na coluna mais curta. Alturas aproximadas, em pixels.
  const alturaDireita = (bem ? 0 : 135) + (ehPc ? (temMonitor === "sim" ? 420 : 320) : 0) + 105 + Math.ceil(fotos.length / 4) * 110;
  const observacaoAEsquerda = alturaDireita > 520;
  const campoObservacao = (
    <Cartao className="flex flex-1 flex-col">
      <label htmlFor="observacao" className="mb-3 block font-semibold text-slate-900">
        Observação
      </label>
      {/* Estica até o fim da coluna: é o campo que mais aproveita o espaço. */}
      <Textarea
        id="observacao"
        name="observacao"
        value={observacao}
        onChange={(e) => setObservacao(e.target.value)}
        placeholder="Avarias, peças faltando, quem usa…"
        maxLength={2000}
        className="min-h-28 flex-1"
      />
    </Cartao>
  );

  return (
    <form onSubmit={enviar} className="space-y-4" onInput={() => erro && setErro(null)}>
      <p className="text-sm text-slate-600">
        Campos com <b className="text-amber-700">•</b> são obrigatórios. Se faltar algum, ou se um número já existir, dá para
        salvar do mesmo jeito: o bem fica marcado como pendente.
      </p>
      <div className="grid gap-2 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-2">
          <Cartao className="flex flex-1 flex-col">
            <h2 className="mb-4 font-semibold text-slate-900">Identificação</h2>
            <div className="flex flex-1 flex-col justify-between gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo
                rotulo="Nº de patrimônio"
                pendente={!semPatrimonio}
                htmlFor="numeroPrincipal"
                dica={
                  semPatrimonio
                    ? "O bem fica identificado pelo código interno, sem pendência."
                    : conferencia
                      ? conferencia.ok
                        ? (conferencia.formato ?? undefined)
                        : textoForaDoPadrao(conferencia)
                      : "Se não souber agora, deixe em branco: fica pendente."
                }
              >
                <Input
                  id="numeroPrincipal"
                  value={semPatrimonio ? "" : principal}
                  disabled={semPatrimonio}
                  onChange={(e) => setPrincipal(e.target.value)}
                  autoComplete="off"
                  autoCapitalize="characters"
                  inputMode="text"
                  autoFocus={!bem}
                  maxLength={40}
                  className={conferencia && !conferencia.ok ? "border-amber-500" : undefined}
                />
                <label className="flex cursor-pointer items-center gap-2 py-1 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={semPatrimonio}
                    onChange={(e) => setSemPatrimonio(e.target.checked)}
                    className="size-5 accent-blue-700"
                  />
                  Este bem não tem patrimônio
                </label>
                {!semPatrimonio && <AvisoPatrimonio valor={principal} ignorar={ignorar} ehMonitor={tipo === "monitor"} />}
              </Campo>
              <Campo rotulo="Outros números ou códigos" htmlFor="numerosSecundarios" dica="Um por linha. Servem no lugar da série quando o bem não tem uma.">
                <Textarea
                  id="numerosSecundarios"
                  rows={1}
                  value={secundarios}
                  onChange={(e) => setSecundarios(e.target.value)}
                  autoComplete="off"
                />
                <div aria-live="polite" className="space-y-1">
                  {semRepetir(secundarios).slice(0, 5).map((valor, i) => (
                    <AvisoFormato
                      key={i}
                      valor={valor}
                      origemId={origemId}
                      formatos={regras.formatos}
                      aoCorrigir={(numero) => setSecundarios(trocarNumero(secundarios, valor, numero))}
                    />
                  ))}
                </div>
              </Campo>
            </div>
            <Campo rotulo="Descrição *" htmlFor="descricao" dica="Ex.: Monitor AOC 24P1U">
              <Input id="descricao" name="descricao" defaultValue={bem?.descricao} maxLength={200} required />
            </Campo>
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo rotulo="Categoria" htmlFor="categoria">
                <Select id="categoria" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
                  <option value="">(sem categoria)</option>
                  {categorias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </Select>
              </Campo>
              <Campo rotulo="Nº de série" pendente={cobraSerie(regras.origens, origemId) && (ehPc || tipo === "monitor")} htmlFor="numSerie">
                <Input id="numSerie" name="numSerie" defaultValue={bem?.numSerie ?? ""} autoComplete="off" autoCapitalize="characters" maxLength={120} />
              </Campo>
              <Campo rotulo="Marca" htmlFor="marca">
                <Input id="marca" name="marca" defaultValue={bem?.marca ?? ""} maxLength={80} />
              </Campo>
              <Campo rotulo="Modelo" htmlFor="modelo">
                <Input id="modelo" name="modelo" defaultValue={bem?.modelo ?? ""} maxLength={80} />
              </Campo>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Campo rotulo="Origem *" htmlFor="origem">
                <Select id="origem" value={origemId} onChange={(e) => setOrigemId(e.target.value)}>
                  {regras.origens.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nome}
                    </option>
                  ))}
                </Select>
              </Campo>
              <Campo rotulo="Estado de conservação" pendente htmlFor="conservacao">
                <Select id="conservacao" name="conservacao" defaultValue={bem?.conservacao ?? ""}>
                  <option value="">(escolha)</option>
                  {CONSERVACOES.map((c) => (
                    <option key={c.valor} value={c.valor}>
                      {c.rotulo}
                    </option>
                  ))}
                </Select>
              </Campo>
              <Campo rotulo="Status *" htmlFor="status">
                <Select id="status" name="status" defaultValue={bem?.status ?? "ativo"}>
                  {STATUS.map((s) => (
                    <option key={s.valor} value={s.valor}>
                      {s.rotulo}
                    </option>
                  ))}
                </Select>
              </Campo>
            </div>
            </div>
          </Cartao>
          {observacaoAEsquerda && campoObservacao}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          {!bem && (
            <Cartao className="space-y-4">
              <h2 className="font-semibold text-slate-900">Onde está</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo rotulo="Local (andar, sala)" pendente htmlFor="local">
                  <Select id="local" value={localId} onChange={(e) => setLocalId(e.target.value)}>
                    <option value="">(sem local)</option>
                    {locais.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.nome}
                      </option>
                    ))}
                  </Select>
                </Campo>
                <Campo rotulo="Setor" pendente htmlFor="setor">
                  <Select id="setor" value={setorId} onChange={(e) => setSetorId(e.target.value)}>
                    <option value="">(sem setor)</option>
                    {setores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nome}
                      </option>
                    ))}
                  </Select>
                </Campo>
              </div>
            </Cartao>
          )}
          {ehPc && (
            <Cartao className="space-y-4">
              <h2 className="font-semibold text-slate-900">Computador</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo rotulo="Nome na rede" htmlFor="nomeRede" dica="Ex.: PCTESTE01">
                  <Input id="nomeRede" name="nomeRede" defaultValue={bem?.computador?.nomeRede ?? ""} autoCapitalize="characters" autoComplete="off" maxLength={60} />
                </Campo>
                <Campo rotulo="Guichê" htmlFor="guiche">
                  <Input id="guiche" name="guiche" defaultValue={bem?.computador?.guiche ?? ""} maxLength={40} />
                </Campo>
              </div>
              <Campo rotulo="Licença usada" pendente htmlFor="licenca">
                <Input id="licenca" name="licenca" list="lista-licencas" defaultValue={bem?.computador?.licenca ?? ""} autoComplete="off" maxLength={200} />
                <datalist id="lista-licencas">
                  {licencas.map((l) => (
                    <option key={l} value={l} />
                  ))}
                </datalist>
              </Campo>
              <Campo rotulo="Tem monitor secundário?" pendente htmlFor="temMonitor">
                <Select id="temMonitor" value={temMonitor} onChange={(e) => setTemMonitor(e.target.value as typeof temMonitor)}>
                  <option value="">(escolha)</option>
                  <option value="sim">Sim, com patrimônio próprio</option>
                  <option value="mesmo">Sim, com o mesmo patrimônio do computador</option>
                  <option value="sem">Sim, sem patrimônio (sem plaqueta)</option>
                  <option value="nao">Não</option>
                </Select>
              </Campo>
              <div hidden={temMonitor !== "sim"}>
                <Campo
                  rotulo="Patrimônio do monitor"
                  htmlFor="monitores"
                  dica="Um por linha; aceita também o código BEM-000000. Se o monitor ainda não está cadastrado, salve assim: a ficha do computador terá um botão para cadastrá-lo."
                >
                  <Textarea id="monitores" rows={2} value={monitores} onChange={(e) => setMonitores(e.target.value)} autoComplete="off" />
                  {temMonitor === "sim" && (
                    <div aria-live="polite" className="space-y-2">
                      {semRepetir(monitores).slice(0, 5).map((valor, i) => {
                        const trocar = (numero: string) => setMonitores(trocarNumero(monitores, valor, numero));
                        return (
                          <div key={i} className="space-y-1">
                            {/* O código interno e o "X" (tem, mas não se sabe o número) não são patrimônio. */}
                            {!/^BEM-\d+$/i.test(valor) && !ehMonitorSemNumero(valor) && (
                              <AvisoFormato valor={valor} origemId={origemId} formatos={regras.formatos} aoCorrigir={trocar} />
                            )}
                            <AvisoMonitor valor={valor} numeroDoPc={semPatrimonio ? "" : principal} ignorar={ignorar} aoEscolher={trocar} />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Campo>
              </div>
            </Cartao>
          )}
          <Cartao className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="font-semibold text-slate-900">Fotos</h2>
              <span className="text-xs text-slate-600">
                {fotos.length}/{MAX_FOTOS}
              </span>
            </div>
            {fotos.length > 0 && (
              <ul className="grid grid-cols-4 gap-2">
                {fotos.map((f) => (
                  <li key={f.tipo === "salva" ? f.chave : f.idLocal} className="relative aspect-square overflow-hidden rounded-lg bg-slate-100">
                    {/* eslint-disable-next-line @next/next/no-img-element -- prévia local/protegida */}
                    <img src={f.preview} alt="" className="size-full object-cover" />
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => setFotos((atuais) => atuais.filter((x) => x !== f))}
                      className="absolute top-1 right-1 flex size-7 items-center justify-center rounded-full bg-black/60 text-white"
                      aria-label="Remover foto"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {fotos.length < MAX_FOTOS && (
              <div className="flex gap-2">
                {[
                  { rotulo: "Tirar foto", capture: "environment" as const, multiple: false },
                  { rotulo: "Galeria", capture: undefined, multiple: true },
                ].map((b) => (
                  <label key={b.rotulo} className={cx(classesBotao("secundario"), "flex-1 cursor-pointer")}>
                    {b.rotulo}
                    <input
                      type="file"
                      accept="image/*"
                      capture={b.capture}
                      multiple={b.multiple}
                      className="sr-only"
                      disabled={ocupado}
                      onChange={(e) => {
                        adicionarArquivos(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                ))}
              </div>
            )}
          </Cartao>
          {!observacaoAEsquerda && campoObservacao}
        </div>
      </div>

      {erro?.erro && (
        <div ref={caixaErro} role="alert" className="space-y-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          <p>{erro.erro}</p>
        </div>
      )}

      <div className="sticky bottom-16 z-[5] -mx-4 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:bottom-0 sm:-mx-7 sm:flex sm:justify-end sm:px-7">
        <button type="submit" disabled={ocupado} className={cx(classesBotao("primario"), "w-full sm:w-auto")}>
          {fase === "fotos" ? "Enviando fotos…" : fase === "salvando" ? "Salvando…" : bem ? "Salvar alterações" : "Cadastrar bem"}
        </button>
      </div>
    </form>
  );
}
