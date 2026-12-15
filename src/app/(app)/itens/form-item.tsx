"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Campo, Cartao, classesBotao, cx, Input, Select } from "@/components/ui";
import { prepararImagem } from "@/lib/imagem";
import { ESTADOS, MAX_FOTOS, type DadosItem } from "@/lib/itens";
import type { OpcaoSetor } from "@/lib/locais";
import { prepararFotos, salvarItem } from "./actions";

type FotoNoForm =
  | { tipo: "salva"; chave: string; chaveMiniatura: string; preview: string }
  | { tipo: "nova"; idLocal: string; arquivo: File; preview: string };

export type ItemParaEdicao = {
  id: string;
  numPatrimonio: string;
  numSerie: string | null;
  descricao: string;
  categoria: string | null;
  estado: DadosItem["estado"];
  observacao: string | null;
  salaId: string;
  setorId: string;
  fotos: { chave: string; chaveMiniatura: string }[];
};

const CHAVE_ULTIMO_LOCAL = "catalogo:ultimoLocal";

export function FormItem({
  opcoes,
  categorias,
  item,
}: {
  opcoes: OpcaoSetor[];
  categorias: string[];
  item?: ItemParaEdicao;
}) {
  const [setorId, setSetorId] = useState(item?.setorId ?? "");
  const [salaId, setSalaId] = useState(item?.salaId ?? "");
  const [fotos, setFotos] = useState<FotoNoForm[]>(
    () => item?.fotos.map((f) => ({ tipo: "salva", ...f, preview: `/${f.chaveMiniatura}` })) ?? [],
  );
  const [erro, setErro] = useState<{ texto: string; itemExistenteId?: string } | null>(null);
  const [fase, setFase] = useState<"ocioso" | "fotos" | "salvando">("ocioso");
  const [, startTransition] = useTransition();
  const urlsCriadas = useRef<string[]>([]);

  // Item novo: começa no último setor/sala usados neste aparelho.
  useEffect(() => {
    if (item) return;
    try {
      const salvo = JSON.parse(localStorage.getItem(CHAVE_ULTIMO_LOCAL) ?? "null");
      const setor = opcoes.find((s) => s.id === salvo?.setorId);
      if (setor?.salas.some((s) => s.id === salvo.salaId)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage só existe no navegador
        setSetorId(setor.id);
        setSalaId(salvo.salaId);
      }
    } catch {}
  }, [item, opcoes]);

  useEffect(() => () => urlsCriadas.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const salasDoSetor = opcoes.find((s) => s.id === setorId)?.salas ?? [];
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
    if (lista.length > vagas) setErro({ texto: `No máximo ${MAX_FOTOS} fotos por item.` });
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
      const envios = [
        [destino.foto.url, jpeg],
        [destino.miniatura.url, miniatura],
      ] as const;
      for (const [url, blob] of envios) {
        const resposta = await fetch(url, { method: "PUT", body: blob, headers: { "Content-Type": "image/jpeg" } });
        if (!resposta.ok) throw new Error(`Falha ao enviar foto (${resposta.status}).`);
      }
      enviadas.set(foto.idLocal, {
        tipo: "salva",
        chave: destino.foto.chave,
        chaveMiniatura: destino.miniatura.chave,
        preview: foto.preview,
      });
    }
    const resultado = fotos.map((f) => (f.tipo === "nova" ? enviadas.get(f.idLocal)! : f));
    // Guarda o progresso: se o salvamento falhar, não reenvia as mesmas fotos.
    setFotos(resultado);
    return resultado;
  }

  async function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (ocupado) return;
    const form = new FormData(evento.currentTarget);
    setErro(null);
    if (!salaId) {
      setErro({ texto: "Escolha o setor e a sala." });
      return;
    }

    let fotosFinais: FotoNoForm[];
    try {
      setFase("fotos");
      fotosFinais = await enviarFotosNovas();
    } catch (e) {
      setFase("ocioso");
      setErro({ texto: e instanceof Error ? e.message : "Falha ao enviar as fotos." });
      return;
    }

    const dados: DadosItem = {
      numPatrimonio: String(form.get("numPatrimonio") ?? ""),
      numSerie: String(form.get("numSerie") ?? ""),
      descricao: String(form.get("descricao") ?? ""),
      categoria: String(form.get("categoria") ?? ""),
      estado: String(form.get("estado") ?? "") as DadosItem["estado"],
      observacao: String(form.get("observacao") ?? ""),
      salaId,
      fotos: fotosFinais.flatMap((f) => (f.tipo === "salva" ? [{ chave: f.chave, chaveMiniatura: f.chaveMiniatura }] : [])),
    };

    if (!item) localStorage.setItem(CHAVE_ULTIMO_LOCAL, JSON.stringify({ setorId, salaId }));

    setFase("salvando");
    startTransition(async () => {
      const r = await salvarItem(item?.id ?? null, dados);
      // Sucesso redireciona; só chega aqui com erro.
      if (r?.erro) setErro({ texto: r.erro, itemExistenteId: r.itemExistenteId });
      setFase("ocioso");
    });
  }

  return (
    <form onSubmit={enviar} className="space-y-4" onInput={() => erro && setErro(null)}>
      <Cartao className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Nº de patrimônio *" htmlFor="numPatrimonio">
            <Input
              id="numPatrimonio"
              name="numPatrimonio"
              defaultValue={item?.numPatrimonio}
              autoComplete="off"
              autoCapitalize="characters"
              autoFocus={!item}
              maxLength={60}
              required
            />
          </Campo>
          <Campo rotulo="Nº de série" htmlFor="numSerie">
            <Input
              id="numSerie"
              name="numSerie"
              defaultValue={item?.numSerie ?? ""}
              autoComplete="off"
              autoCapitalize="characters"
              maxLength={120}
            />
          </Campo>
        </div>
        <Campo rotulo="Descrição *" htmlFor="descricao" dica="Ex.: Notebook Dell Latitude 5440">
          <Input id="descricao" name="descricao" defaultValue={item?.descricao} maxLength={200} required />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Categoria" htmlFor="categoria" dica="Escolha uma já usada ou digite outra.">
            <Input
              id="categoria"
              name="categoria"
              list="lista-categorias"
              defaultValue={item?.categoria ?? ""}
              maxLength={60}
              autoComplete="off"
            />
            <datalist id="lista-categorias">
              {categorias.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Campo>
          <Campo rotulo="Estado *" htmlFor="estado">
            <Select id="estado" name="estado" defaultValue={item?.estado ?? "bom"} required>
              {ESTADOS.map((e) => (
                <option key={e.valor} value={e.valor}>
                  {e.rotulo}
                </option>
              ))}
            </Select>
          </Campo>
        </div>
      </Cartao>

      <Cartao className="space-y-4">
        <h2 className="font-medium text-slate-900">Onde está</h2>
        {opcoes.length === 0 ? (
          <p className="text-sm text-red-700">
            Nenhum setor com salas cadastrado. Peça ao admin para cadastrar em Locais.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Setor *" htmlFor="setor">
              <Select
                id="setor"
                value={setorId}
                onChange={(e) => {
                  setSetorId(e.target.value);
                  setSalaId("");
                }}
                required
              >
                <option value="" disabled>
                  Escolha o setor
                </option>
                {opcoes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                  </option>
                ))}
              </Select>
            </Campo>
            <Campo rotulo="Sala *" htmlFor="sala">
              <Select
                id="sala"
                value={salaId}
                onChange={(e) => setSalaId(e.target.value)}
                disabled={!setorId}
                required
              >
                <option value="" disabled>
                  {setorId ? "Escolha a sala" : "Escolha o setor primeiro"}
                </option>
                {salasDoSetor.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                  </option>
                ))}
              </Select>
            </Campo>
          </div>
        )}
      </Cartao>

      <Cartao className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-medium text-slate-900">Fotos</h2>
          <span className="text-xs text-slate-500">
            {fotos.length}/{MAX_FOTOS}
          </span>
        </div>
        {fotos.length > 0 && (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {fotos.map((f) => {
              const chave = f.tipo === "salva" ? f.chave : f.idLocal;
              return (
                <li key={chave} className="relative aspect-square overflow-hidden rounded-lg bg-slate-100">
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
              );
            })}
          </ul>
        )}
        {fotos.length < MAX_FOTOS && (
          <div className="flex gap-2">
            <label className={cx(classesBotao("secundario"), "flex-1 cursor-pointer")}>
              Tirar foto
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                disabled={ocupado}
                onChange={(e) => {
                  adicionarArquivos(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
            <label className={cx(classesBotao("secundario"), "flex-1 cursor-pointer")}>
              Galeria
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                disabled={ocupado}
                onChange={(e) => {
                  adicionarArquivos(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        )}
      </Cartao>

      <Cartao>
        <Campo rotulo="Observação" htmlFor="observacao" dica="Como está o item: riscos, peças faltando, defeitos…">
          <textarea
            id="observacao"
            name="observacao"
            defaultValue={item?.observacao ?? ""}
            rows={3}
            maxLength={2000}
            className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
          />
        </Campo>
      </Cartao>

      {erro && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {erro.texto}
          {erro.itemExistenteId && (
            <>
              {" "}
              <Link href={`/itens/${erro.itemExistenteId}`} className="font-medium underline">
                Ver item cadastrado
              </Link>
            </>
          )}
        </p>
      )}

      <div className="sticky bottom-16 z-[5] -mx-4 border-t border-slate-200 bg-slate-50/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
        <button type="submit" disabled={ocupado} className={cx(classesBotao("primario"), "w-full sm:w-auto")}>
          {fase === "fotos" ? "Enviando fotos…" : fase === "salvando" ? "Salvando…" : item ? "Salvar alterações" : "Cadastrar item"}
        </button>
      </div>
    </form>
  );
}
