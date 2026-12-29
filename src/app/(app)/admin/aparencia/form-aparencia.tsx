"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Marca } from "@/components/cabecalho";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Campo, Cartao, classesBotao, cx, Input, Selo } from "@/components/ui";
import { APARENCIA_PADRAO, ROTULOS_APARENCIA, variaveisCss, type Aparencia } from "@/lib/aparencia";
import { escalaDeTons, escalaEscura } from "@/lib/cores";
import { salvarAparencia } from "./actions";

const COR = /^#[0-9a-f]{6}$/i;

const TEXTOS: { campo: keyof Aparencia; max: number; dica: string; obrigatorio?: boolean }[] = [
  { campo: "nomeSistema", max: 40, dica: "Aparece no topo, na tela de entrada e na aba do navegador.", obrigatorio: true },
  { campo: "unidade", max: 30, dica: "Opcional. Ex.: Setor de TI." },
  { campo: "instituicao", max: 40, dica: "Nome curto ou sigla, ao lado da logo. Se a logo já tem o nome, deixe em branco." },
  { campo: "instituicaoDescricao", max: 100, dica: "Aparece na tela de entrada e no rodapé." },
  { campo: "orgaoSuperior", max: 60, dica: "Opcional. Aparece na tela de entrada e no rodapé. Ex.: Prefeitura Municipal." },
  { campo: "orgaoSuperiorDescricao", max: 60, dica: "Opcional. Ex.: Secretaria de Administração." },
];

export function FormAparencia({ inicial, logoAtual }: { inicial: Aparencia; logoAtual: string | null }) {
  const [valores, setValores] = useState(inicial);
  const [logoNova, setLogoNova] = useState<string | null>(null);
  const [remover, setRemover] = useState(false);
  const mudar = (campo: keyof Aparencia, valor: string) => setValores((v) => ({ ...v, [campo]: valor }));

  useEffect(() => () => void (logoNova && URL.revokeObjectURL(logoNova)), [logoNova]);

  // Enquanto o código da cor está pela metade, a prévia fica com a última salva.
  const naPrevia = { ...valores };
  const valida = COR.test(valores.corPrincipal);
  if (!valida) naPrevia.corPrincipal = inicial.corPrincipal;
  const cor = naPrevia.corPrincipal.toLowerCase();
  const ajustada = [escalaEscura(cor)[700] !== cor && "clareia no tema escuro", escalaDeTons(cor)[700] !== cor && "escurece no tema claro"].filter(Boolean);

  return (
    <FormAcao action={salvarAparencia} className="space-y-2">
      <Cartao className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Prévia</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {(["escuro", "claro"] as const).map((tema) => (
            <div
              key={tema}
              aria-hidden
              inert
              data-tema={tema}
              className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-slate-700"
              style={variaveisCss(naPrevia, tema) as CSSProperties}
            >
              <div className="border-b border-slate-200 px-4 py-3">
                <Marca textos={naPrevia} logo={remover ? null : (logoNova ?? logoAtual)} />
              </div>
              <div className="p-4">
                <p className="text-2xl font-light tracking-tight text-slate-900">Título da página</p>
                <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
                  <span className={classesBotao("primario")}>Botão</span>
                  <span className="text-blue-700 underline">Link</span>
                  <Selo cor="azul">Selo</Selo>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Cartao>

      <Cartao className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <h2 className="text-sm font-semibold text-slate-900 sm:col-span-2 xl:col-span-3">Textos</h2>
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

      <div className="grid gap-2 lg:grid-cols-2">
        <Cartao className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Logo</h2>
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
              className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border file:border-solid file:border-slate-300 file:bg-superficie file:px-4 file:py-2 file:font-semibold"
            />
          </Campo>
          {logoAtual && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" name="removerLogo" value="1" checked={remover} onChange={(e) => setRemover(e.target.checked)} className="size-5" />
              Tirar a logo atual
            </label>
          )}
        </Cartao>

        <Cartao className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Cor</h2>
          <Campo rotulo={ROTULOS_APARENCIA.corPrincipal} htmlFor="corPrincipal" dica="Botões, links, gráficos e o que pede atenção. O resto é neutro.">
            <div className="flex max-w-md gap-2">
              <input
                type="color"
                aria-label="Escolher a cor principal"
                value={cor}
                onChange={(e) => mudar("corPrincipal", e.target.value)}
                className="h-auto w-14 shrink-0 cursor-pointer rounded-lg border border-slate-300 bg-superficie p-1"
              />
              <Input
                id="corPrincipal"
                name="corPrincipal"
                value={valores.corPrincipal}
                onChange={(e) => mudar("corPrincipal", e.target.value.trim())}
                pattern="#[0-9a-fA-F]{6}"
                title="Use o formato #rrggbb"
                maxLength={7}
                required
                autoComplete="off"
                spellCheck={false}
                className="font-mono"
              />
              <button type="button" className={cx(classesBotao("secundario", true), "shrink-0")} onClick={() => mudar("corPrincipal", APARENCIA_PADRAO.corPrincipal)}>
                Usar a padrão
              </button>
            </div>
            {ajustada.length > 0 && <p className="text-xs text-slate-600">Para dar leitura, o sistema {ajustada.join(" e ")}.</p>}
          </Campo>
          {/* O visual atual não usa estas duas; ficam guardadas para os modelos já exportados. */}
          <input type="hidden" name="corRodape" value={inicial.corRodape} />
          <input type="hidden" name="corDestaque" value={inicial.corDestaque} />
        </Cartao>
      </div>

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

      <BotaoEnviar className="mt-2 w-full sm:w-auto">Salvar aparência</BotaoEnviar>
    </FormAcao>
  );
}
