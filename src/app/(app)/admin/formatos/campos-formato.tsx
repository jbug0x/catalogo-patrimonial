"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Campo, cx, Input, Select } from "@/components/ui";
import { descreverFormato, exemploDeNumero, type FormatoNumero } from "@/lib/regras";

type Opcao = { id: string; nome: string };

/** Campos de um formato, com o exemplo mudando enquanto se preenche. */
export function CamposFormato({ origens, formato }: { origens: Opcao[]; formato?: FormatoNumero }) {
  const id = useId();
  const raiz = useRef<HTMLDivElement>(null);
  const [previa, setPrevia] = useState<string | null>(formato ? montarPrevia(formato) : null);

  function atualizar() {
    const form = raiz.current?.closest("form");
    if (!form) return;
    const dados = new FormData(form);
    const txt = (k: string) => String(dados.get(k) ?? "").trim();
    const tamanhoMin = Number(txt("tamanhoMin"));
    const tamanhoMax = Number(txt("tamanhoMax") || tamanhoMin);
    const valido = Number.isInteger(tamanhoMin) && Number.isInteger(tamanhoMax) && tamanhoMin >= 1 && tamanhoMax >= tamanhoMin && tamanhoMax <= 40;
    setPrevia(
      valido
        ? montarPrevia({ prefixo: txt("prefixo"), sufixo: txt("sufixo"), tamanhoMin, tamanhoMax, aceitaLetras: txt("aceitaLetras") === "sim" })
        : null,
    );
  }

  // Depois de criar, o formulário é esvaziado: o exemplo antigo sai junto.
  useEffect(() => {
    const form = raiz.current?.closest("form");
    const limpar = () => setPrevia(null);
    form?.addEventListener("reset", limpar);
    return () => form?.removeEventListener("reset", limpar);
  }, []);

  return (
    <div ref={raiz} onInput={atualizar} className="space-y-4">
      <Campo rotulo="Nome" htmlFor={`${id}-nome`}>
        <Input id={`${id}-nome`} name="nome" defaultValue={formato?.nome} placeholder="Ex.: Plaqueta atual" maxLength={60} required />
      </Campo>
      <div className="grid grid-cols-2 items-start gap-4">
        <Campo rotulo="Começa com" htmlFor={`${id}-prefixo`} dica="Em branco se varia.">
          <Input id={`${id}-prefixo`} name="prefixo" defaultValue={formato?.prefixo} maxLength={20} autoComplete="off" />
        </Campo>
        <Campo rotulo="Quantidade" htmlFor={`${id}-min`} dica="De dígitos ou letras, sem contar o começo e o final.">
          <Input
            id={`${id}-min`}
            name="tamanhoMin"
            type="number"
            min={1}
            max={40}
            defaultValue={formato?.tamanhoMin}
            required
          />
        </Campo>
        <Campo rotulo="Quantidade máxima" htmlFor={`${id}-max`} dica="Só se varia.">
          <Input
            id={`${id}-max`}
            name="tamanhoMax"
            type="number"
            min={1}
            max={40}
            defaultValue={formato && formato.tamanhoMax !== formato.tamanhoMin ? formato.tamanhoMax : undefined}
          />
        </Campo>
        <Campo rotulo="Termina com" htmlFor={`${id}-sufixo`} dica="Em branco se não tem.">
          <Input id={`${id}-sufixo`} name="sufixo" defaultValue={formato?.sufixo} maxLength={20} autoComplete="off" />
        </Campo>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Entre o começo e o final" htmlFor={`${id}-letras`}>
          <Select id={`${id}-letras`} name="aceitaLetras" defaultValue={formato?.aceitaLetras ? "sim" : "nao"}>
            <option value="nao">Só dígitos</option>
            <option value="sim">Letras, dígitos, ponto ou hífen</option>
          </Select>
        </Campo>
        <Campo rotulo="Vale para" htmlFor={`${id}-origem`}>
          <Select id={`${id}-origem`} name="origemId" defaultValue={formato?.origemId ?? ""}>
            <option value="">Bens de qualquer origem</option>
            {origens.map((o) => (
              <option key={o.id} value={o.id}>
                Só origem {o.nome}
              </option>
            ))}
          </Select>
        </Campo>
      </div>
      <p className={cx("text-sm break-all", previa ? "text-slate-900" : "text-slate-600")}>{previa ?? "Preencha a quantidade para ver um exemplo de como fica."}</p>
    </div>
  );
}

const montarPrevia = (f: Parameters<typeof descreverFormato>[0]) => `Fica assim: ${exemploDeNumero(f)} (${descreverFormato(f)})`;
