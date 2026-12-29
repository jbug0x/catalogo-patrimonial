"use client";

import { useState } from "react";
import { textoForaDoPadrao } from "@/app/(app)/bens/avisos-numero";
import { Campo, Cartao, cx, Input, Select } from "@/components/ui";
import { conferirNumero, type Regras } from "@/lib/regras";

/** Confere um número com os formatos já salvos, sem gravar nada. */
export function TestarNumero({ origens, formatos }: Regras) {
  const [numero, setNumero] = useState("");
  const [origemId, setOrigemId] = useState(origens[0].id);
  const n = numero.trim();
  const r = n ? conferirNumero(n, origemId, formatos) : null;
  return (
    <Cartao className="space-y-3">
      <h2 className="text-sm font-semibold text-slate-900">Testar um número</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Número" htmlFor="testar-numero">
          <Input id="testar-numero" value={numero} onChange={(e) => setNumero(e.target.value)} maxLength={40} autoComplete="off" />
        </Campo>
        <Campo rotulo="Origem do bem" htmlFor="testar-origem">
          <Select id="testar-origem" value={origemId} onChange={(e) => setOrigemId(e.target.value)}>
            {origens.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nome}
              </option>
            ))}
          </Select>
        </Campo>
      </div>
      <p role="status" className={cx("text-sm", !r ? "text-slate-600" : r.ok ? "text-emerald-700" : "text-amber-800")}>
        {!r
          ? "Digite um número para ver se ele segue algum formato. Nada é gravado."
          : r.ok
            ? r.formato
              ? `Aceito: ${r.formato}.`
              : "Aceito: nenhum formato vale para essa origem, então qualquer número serve."
            : `${textoForaDoPadrao(r)}.${r.sugestao ? ` Sugestão: ${r.sugestao}.` : ""}`}
      </p>
    </Cartao>
  );
}
