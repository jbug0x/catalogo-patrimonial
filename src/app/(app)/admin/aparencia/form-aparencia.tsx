"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Cabecalho, NomeDoSistema, Rodape } from "@/components/cabecalho";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Campo, Cartao, classesBotao, Input, TracoTitulo } from "@/components/ui";
import { APARENCIA_PADRAO, ROTULOS_APARENCIA, variaveisCss, type Aparencia } from "@/lib/aparencia";
import { corLegivel } from "@/lib/cores";
import { salvarAparencia } from "./actions";

const COR = /^#[0-9a-f]{6}$/i;

const TEXTOS: { campo: keyof Aparencia; max: number; dica: string; obrigatorio?: boolean }[] = [
  { campo: "nomeSistema", max: 40, dica: "Aparece na faixa do topo e na aba do navegador.", obrigatorio: true },
  { campo: "unidade", max: 30, dica: "Opcional. Ex.: Setor de TI." },
  { campo: "instituicao", max: 40, dica: "Nome curto ou sigla, ao lado da logo. Se a logo já tem o nome, deixe em branco." },
  { campo: "instituicaoDescricao", max: 100, dica: "Aparece embaixo do nome curto e no rodapé." },
  { campo: "orgaoSuperior", max: 60, dica: "Opcional, à direita do cabeçalho. Ex.: Prefeitura Municipal." },
  { campo: "orgaoSuperiorDescricao", max: 60, dica: "Opcional. Ex.: Secretaria de Administração." },
];

const CORES: { campo: "corPrincipal" | "corRodape" | "corDestaque"; dica: string }[] = [
  { campo: "corPrincipal", dica: "Cabeçalho, botões, links e gráficos. Os outros tons saem dela." },
  { campo: "corRodape", dica: "Faixa no fim da página." },
  { campo: "corDestaque", dica: "Traço embaixo dos títulos." },
];

export function FormAparencia({ inicial, logoAtual }: { inicial: Aparencia; logoAtual: string | null }) {
  const [valores, setValores] = useState(inicial);
  const [logoNova, setLogoNova] = useState<string | null>(null);
  const [remover, setRemover] = useState(false);
  const mudar = (campo: keyof Aparencia, valor: string) => setValores((v) => ({ ...v, [campo]: valor }));

  useEffect(() => () => void (logoNova && URL.revokeObjectURL(logoNova)), [logoNova]);

  // Enquanto o código da cor está pela metade, a prévia fica com a última salva.
  const naPrevia = { ...valores };
  for (const { campo } of CORES) if (!COR.test(valores[campo])) naPrevia[campo] = inicial[campo];

  return (
    <FormAcao action={salvarAparencia} className="space-y-4">
      <Cartao className="space-y-3">
        <h2 className="font-bold text-slate-700">Prévia</h2>
        <div
          aria-hidden
          inert
          className="isolate overflow-hidden rounded-lg border border-slate-300 bg-slate-50"
          style={variaveisCss(naPrevia) as CSSProperties}
        >
          <Cabecalho textos={naPrevia} logo={remover ? null : (logoNova ?? logoAtual)}>
            <NomeDoSistema textos={naPrevia} />
          </Cabecalho>
          <div className="flex flex-wrap items-center gap-4 p-4 sm:p-6">
            <div>
              <p className="font-display text-xl font-extrabold text-slate-700">Título da página</p>
              <TracoTitulo />
            </div>
            <span className={classesBotao("primario")}>Botão</span>
            <span className="font-medium text-blue-700 underline">Link</span>
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">Selo</span>
          </div>
          <Rodape textos={naPrevia} codigoFonte={naPrevia.codigoFonte} />
        </div>
      </Cartao>

      <Cartao className="grid gap-4 sm:grid-cols-2">
        <h2 className="font-bold text-slate-700 sm:col-span-2">Textos</h2>
        {TEXTOS.map(({ campo, max, dica, obrigatorio }) => (
          <Campo key={campo} rotulo={`${ROTULOS_APARENCIA[campo]}${obrigatorio ? " *" : ""}`} htmlFor={campo} dica={dica}>
            <Input
              id={campo}
              name={campo}
              maxLength={max}
              required={obrigatorio}
              value={valores[campo]}
              onChange={(e) => mudar(campo, e.target.value)}
              autoComplete="off"
            />
          </Campo>
        ))}
      </Cartao>

      <Cartao className="space-y-3">
        <h2 className="font-bold text-slate-700">Logo</h2>
        <Campo rotulo="Imagem" htmlFor="logo" dica="PNG, JPG ou WebP, até 500 KB. Melhor com fundo transparente ou branco.">
          <input
            id="logo"
            name="logo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const arquivo = e.target.files?.[0];
              setLogoNova(arquivo ? URL.createObjectURL(arquivo) : null);
              if (arquivo) setRemover(false);
            }}
            className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-[10px] file:border file:border-solid file:border-slate-300 file:bg-white file:px-4 file:py-2 file:font-bold"
          />
        </Campo>
        {logoAtual && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" name="removerLogo" value="1" checked={remover} onChange={(e) => setRemover(e.target.checked)} className="size-5" />
            Tirar a logo atual
          </label>
        )}
      </Cartao>

      <Cartao className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-slate-700">Cores</h2>
          <button
            type="button"
            className={classesBotao("secundario", true)}
            onClick={() =>
              setValores((v) => ({
                ...v,
                corPrincipal: APARENCIA_PADRAO.corPrincipal,
                corRodape: APARENCIA_PADRAO.corRodape,
                corDestaque: APARENCIA_PADRAO.corDestaque,
              }))
            }
          >
            Usar as cores padrão
          </button>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {CORES.map(({ campo, dica }) => {
            const valida = COR.test(valores[campo]);
            const usada = valida && campo !== "corDestaque" ? corLegivel(valores[campo]) : null;
            return (
              <Campo key={campo} rotulo={ROTULOS_APARENCIA[campo]} htmlFor={campo} dica={dica}>
                <div className="flex gap-2">
                  <input
                    type="color"
                    aria-label={`Escolher: ${ROTULOS_APARENCIA[campo]}`}
                    value={valida ? valores[campo].toLowerCase() : inicial[campo]}
                    onChange={(e) => mudar(campo, e.target.value)}
                    className="h-[46px] w-14 shrink-0 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                  />
                  <Input
                    id={campo}
                    name={campo}
                    value={valores[campo]}
                    onChange={(e) => mudar(campo, e.target.value.trim())}
                    pattern="#[0-9a-fA-F]{6}"
                    title="Use o formato #rrggbb"
                    maxLength={7}
                    required
                    autoComplete="off"
                    spellCheck={false}
                    className="font-mono"
                  />
                </div>
                {usada && usada !== valores[campo].toLowerCase() && (
                  <p className="text-xs text-amber-800">Clara demais para texto branco: o sistema usa {usada}.</p>
                )}
              </Campo>
            );
          })}
        </div>
      </Cartao>

      <Cartao>
        <Campo
          rotulo={ROTULOS_APARENCIA.codigoFonte}
          htmlFor="codigoFonte"
          dica="Fica no rodapé. Se você modificar o sistema, a licença AGPL-3.0 pede que este link leve à sua versão do código."
        >
          <Input
            id="codigoFonte"
            name="codigoFonte"
            type="url"
            maxLength={300}
            required
            value={valores.codigoFonte}
            onChange={(e) => mudar("codigoFonte", e.target.value)}
          />
        </Campo>
      </Cartao>

      <BotaoEnviar className="w-full sm:w-auto">Salvar aparência</BotaoEnviar>
    </FormAcao>
  );
}
