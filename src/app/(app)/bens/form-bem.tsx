"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Campo, Cartao, classesBotao, cx, Input, Select, Textarea } from "@/components/ui";
import type { OrigemBem } from "@/db/schema";
import { CONSERVACOES, ehCategoriaComputador, MAX_FOTOS, ORIGENS, STATUS, type DadosBem } from "@/lib/bens";
import { prepararImagem } from "@/lib/imagem";
import { classificarNumero, FORMATOS } from "@/lib/patrimonio";
import { prepararFotos, salvarBem, type ResultadoSalvar } from "./actions";

type FotoNoForm =
  | { tipo: "salva"; chave: string; chaveMiniatura: string; preview: string }
  | { tipo: "nova"; idLocal: string; arquivo: File; preview: string };

type Opcao = { id: string; nome: string };

export type BemParaEdicao = {
  id: string;
  numeroPrincipal: string;
  numerosSecundarios: string[];
  descricao: string;
  categoriaId: string | null;
  marca: string | null;
  modelo: string | null;
  numSerie: string | null;
  origem: OrigemBem;
  conservacao: DadosBem["conservacao"] | null;
  status: DadosBem["status"];
  observacao: string | null;
  computador: { nomeRede: string | null; licenca: string | null; guiche: string | null; monitores: string[] } | null;
  /** Valores da coluna Monitor da planilha que ainda não têm vínculo. */
  monitoresSemVinculo: string[];
  fotos: { chave: string; chaveMiniatura: string }[];
};

const CHAVE_ULTIMO_LOCAL = "patrimonio:ultimoLocal";

export function FormBem({
  categorias,
  locais,
  setores,
  licencas,
  bem,
}: {
  categorias: Opcao[];
  locais: Opcao[];
  setores: Opcao[];
  licencas: string[];
  bem?: BemParaEdicao;
}) {
  const [categoriaId, setCategoriaId] = useState(bem?.categoriaId ?? "");
  const [origem, setOrigem] = useState<OrigemBem>(bem?.origem ?? "procon");
  const [principal, setPrincipal] = useState(bem?.numeroPrincipal ?? "");
  const [localId, setLocalId] = useState("");
  const [setorId, setSetorId] = useState("");
  const [fotos, setFotos] = useState<FotoNoForm[]>(
    () => bem?.fotos.map((f) => ({ tipo: "salva", ...f, preview: `/${f.chaveMiniatura}` })) ?? [],
  );
  const [erro, setErro] = useState<ResultadoSalvar | null>(null);
  const [aceitarForaDoPadrao, setAceitarForaDoPadrao] = useState(false);
  const [fase, setFase] = useState<"ocioso" | "fotos" | "salvando">("ocioso");
  const [, startTransition] = useTransition();
  const urlsCriadas = useRef<string[]>([]);
  const caixaErro = useRef<HTMLDivElement>(null);

  // Bem novo: começa no último local/setor usados neste aparelho.
  useEffect(() => {
    if (bem) return;
    try {
      const salvo = JSON.parse(localStorage.getItem(CHAVE_ULTIMO_LOCAL) ?? "null");
      /* eslint-disable react-hooks/set-state-in-effect -- localStorage só existe no navegador */
      if (locais.some((l) => l.id === salvo?.localId)) setLocalId(salvo.localId);
      if (setores.some((s) => s.id === salvo?.setorId)) setSetorId(salvo.setorId);
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {}
  }, [bem, locais, setores]);

  useEffect(() => () => urlsCriadas.current.forEach((u) => URL.revokeObjectURL(u)), []);

  // No celular o erro fica abaixo da dobra: rola até ele.
  useEffect(() => {
    if (erro?.erro) caixaErro.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [erro]);

  const ehPc = ehCategoriaComputador(categorias.find((c) => c.id === categoriaId)?.nome);
  const formato = principal.trim() ? classificarNumero(principal.trim(), origem) : null;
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
        return { tipo: "nova", idLocal: crypto.randomUUID(), arquivo, preview };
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
      numeroPrincipal: principal,
      numerosSecundarios: txt("numerosSecundarios"),
      descricao: txt("descricao"),
      categoriaId,
      marca: txt("marca"),
      modelo: txt("modelo"),
      numSerie: txt("numSerie"),
      origem,
      conservacao: txt("conservacao") as DadosBem["conservacao"],
      status: txt("status") as DadosBem["status"],
      localId: bem ? "" : localId,
      setorId: bem ? "" : setorId,
      observacao: txt("observacao"),
      computador: ehPc
        ? { nomeRede: txt("nomeRede"), licenca: txt("licenca"), guiche: txt("guiche"), monitores: txt("monitores") }
        : null,
      fotos: fotosFinais.flatMap((f) => (f.tipo === "salva" ? [{ chave: f.chave, chaveMiniatura: f.chaveMiniatura }] : [])),
      aceitarForaDoPadrao,
    };
    if (!bem) localStorage.setItem(CHAVE_ULTIMO_LOCAL, JSON.stringify({ localId, setorId }));

    setFase("salvando");
    startTransition(async () => {
      const r = await salvarBem(bem?.id ?? null, dados);
      if (r?.erro) setErro(r); // sucesso redireciona
      setFase("ocioso");
    });
  }

  return (
    <form onSubmit={enviar} className="space-y-4" onInput={() => erro && !erro.foraDoPadrao && setErro(null)}>
      <Cartao className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            rotulo="Nº de patrimônio"
            htmlFor="numeroPrincipal"
            dica={
              formato
                ? FORMATOS[formato]
                : "Em branco se o bem não tem número: ele fica identificado pelo código interno."
            }
          >
            <Input
              id="numeroPrincipal"
              value={principal}
              onChange={(e) => setPrincipal(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              inputMode="text"
              autoFocus={!bem}
              maxLength={40}
              className={formato === "fora_padrao" ? "border-amber-500" : undefined}
            />
          </Campo>
          <Campo rotulo="Outros números (antigos)" htmlFor="numerosSecundarios" dica="Um por linha.">
            <Textarea
              id="numerosSecundarios"
              name="numerosSecundarios"
              rows={1}
              defaultValue={bem?.numerosSecundarios.join("\n")}
              autoComplete="off"
            />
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
          <Campo rotulo="Nº de série" htmlFor="numSerie">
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
            <Select id="origem" value={origem} onChange={(e) => setOrigem(e.target.value as OrigemBem)}>
              {ORIGENS.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </Select>
          </Campo>
          <Campo rotulo="Conservação" htmlFor="conservacao">
            <Select id="conservacao" name="conservacao" defaultValue={bem?.conservacao ?? (bem ? "" : "bom")}>
              <option value="">(não informado)</option>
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
      </Cartao>

      {!bem && (
        <Cartao className="space-y-4">
          <h2 className="font-medium text-slate-900">Onde está</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Local" htmlFor="local">
              <Select id="local" value={localId} onChange={(e) => setLocalId(e.target.value)}>
                <option value="">(sem local)</option>
                {locais.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nome}
                  </option>
                ))}
              </Select>
            </Campo>
            <Campo rotulo="Setor responsável" htmlFor="setor">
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
          <h2 className="font-medium text-slate-900">Computador</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Nome na rede" htmlFor="nomeRede" dica="Ex.: PCTESTE01">
              <Input id="nomeRede" name="nomeRede" defaultValue={bem?.computador?.nomeRede ?? ""} autoCapitalize="characters" autoComplete="off" maxLength={60} />
            </Campo>
            <Campo rotulo="Guichê" htmlFor="guiche">
              <Input id="guiche" name="guiche" defaultValue={bem?.computador?.guiche ?? ""} maxLength={40} />
            </Campo>
          </div>
          <Campo rotulo="Licença usada" htmlFor="licenca">
            <Input id="licenca" name="licenca" list="lista-licencas" defaultValue={bem?.computador?.licenca ?? ""} autoComplete="off" maxLength={200} />
            <datalist id="lista-licencas">
              {licencas.map((l) => (
                <option key={l} value={l} />
              ))}
            </datalist>
          </Campo>
          <Campo rotulo="Monitores (patrimônio)" htmlFor="monitores" dica="Um por linha. O monitor precisa estar cadastrado na categoria Monitores.">
            <Textarea id="monitores" name="monitores" rows={2} defaultValue={bem?.computador?.monitores.join("\n")} autoComplete="off" />
          </Campo>
          {bem && bem.monitoresSemVinculo.length > 0 && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Na planilha: {bem.monitoresSemVinculo.map((v) => `"${v || "vazio"}"`).join(", ")} (sem vínculo). O valor
              fica guardado até você informar o monitor acima.
            </p>
          )}
        </Cartao>
      )}

      <Cartao className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-medium text-slate-900">Fotos</h2>
          <span className="text-xs text-slate-500">
            {fotos.length}/{MAX_FOTOS}
          </span>
        </div>
        {fotos.length > 0 && (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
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

      <Cartao>
        <Campo rotulo="Observação" htmlFor="observacao" dica="Avarias, peças faltando, quem usa…">
          <Textarea id="observacao" name="observacao" defaultValue={bem?.observacao ?? ""} rows={3} maxLength={2000} />
        </Campo>
      </Cartao>

      {erro?.erro && (
        <div ref={caixaErro} role="alert" className="space-y-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          <p>
            {erro.erro}
            {erro.bemExistente && (
              <>
                {" "}
                <Link href={`/bens/${erro.bemExistente.id}`} className="font-medium underline">
                  Ver {erro.bemExistente.rotulo}
                </Link>
              </>
            )}
          </p>
          {erro.foraDoPadrao && (
            <label className="flex items-center gap-2 font-medium">
              <input type="checkbox" checked={aceitarForaDoPadrao} onChange={(e) => setAceitarForaDoPadrao(e.target.checked)} className="size-4" />
              Salvar mesmo fora do padrão
            </label>
          )}
        </div>
      )}

      <div className="sticky bottom-16 z-[5] -mx-4 border-t border-slate-200 bg-slate-50/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        <button type="submit" disabled={ocupado} className={cx(classesBotao("primario"), "w-full sm:w-auto")}>
          {fase === "fotos" ? "Enviando fotos…" : fase === "salvando" ? "Salvando…" : bem ? "Salvar alterações" : "Cadastrar bem"}
        </button>
      </div>
    </form>
  );
}
