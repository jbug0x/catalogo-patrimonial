import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { Titulo } from "@/components/ui";
import { db } from "@/db";
import { exigirEditor } from "@/lib/auth";
import { licencasUsadas, obterBem, opcoesDeCadastro } from "@/lib/consultas-bens";
import { ehSemPatrimonio } from "@/lib/patrimonio";
import { lerRegras } from "@/lib/regras-bd";
import { comVoltar, lerVoltar } from "@/lib/voltar";
import { FormBem, type InicialBem } from "../form-bem";

export const metadata: Metadata = { title: "Novo bem" };

const uuid = (v: unknown) => z.uuid().safeParse(v).data;

/** `?monitorDe=<computador>&vinculo=<linha>`: abre pronto para cadastrar o monitor daquele computador. */
export default async function PaginaNovoBem({ searchParams }: PageProps<"/bens/novo">) {
  await exigirEditor();
  const sp = await searchParams;
  const pcId = uuid(sp.monitorDe);
  const voltar = lerVoltar(sp.voltar);
  const [opcoes, licencas, regras, pc] = await Promise.all([opcoesDeCadastro(), licencasUsadas(), lerRegras(db), pcId ? obterBem(pcId) : null]);

  let inicial: InicialBem | undefined;
  if (pc?.computador) {
    const vinculo = pc.computador.monitores.find((m) => m.id === sp.vinculo && !m.monitorId);
    const valor = vinculo?.valorOriginal ?? "";
    inicial = {
      // "X" e "SEM PATRIMÔNIO" querem dizer que existe monitor, mas não se sabe o número.
      numeroPrincipal: /^x$/i.test(valor) || ehSemPatrimonio(valor) ? "" : valor,
      semPatrimonio: pc.computador.monitorSemPatrimonio && (!valor || /^x$/i.test(valor) || ehSemPatrimonio(valor)),
      categoriaId: opcoes.categorias.find((c) => c.tipo === "monitor")?.id,
      localId: pc.localId ?? "",
      setorId: pc.setorId ?? "",
      monitorDe: { computadorId: pc.id, vinculoId: vinculo?.id ?? null },
    };
  }
  const nomePc = pc?.computador?.nomeRede ?? pc?.codigo;

  return (
    <div className="max-w-3xl">
      <Link href={inicial ? comVoltar(`/bens/${pc!.id}`, voltar) : (voltar ?? "/bens")} className="mb-3 inline-block text-sm text-blue-700">
        ‹ {inicial ? nomePc : "Bens"}
      </Link>
      <Titulo descricao={inicial ? `Ao salvar, ele fica ligado ao computador ${nomePc}.` : undefined}>
        {inicial ? "Novo monitor" : "Novo bem"}
      </Titulo>
      <FormBem
        categorias={opcoes.categorias}
        locais={opcoes.locais}
        setores={opcoes.setores}
        licencas={licencas}
        regras={{ ...regras, origens: regras.origens.filter((o) => o.ativo) }}
        inicial={inicial}
        voltar={voltar}
      />
    </div>
  );
}
