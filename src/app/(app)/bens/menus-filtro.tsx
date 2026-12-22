import { Select } from "@/components/ui";
import { CONSERVACOES, ORIGENS, STATUS } from "@/lib/bens";
import type { lerFiltros, opcoesDeCadastro } from "@/lib/consultas-bens";

/** Menus de filtro comuns à lista de bens e ao Resumo. */
export function MenusFiltro({
  parametros,
  opcoes,
}: {
  parametros: ReturnType<typeof lerFiltros>["parametros"];
  opcoes: Awaited<ReturnType<typeof opcoesDeCadastro>>;
}) {
  return (
    <>
      <Select name="categoria" defaultValue={parametros.categoria} aria-label="Categoria">
        <option value="">Todas as categorias</option>
        <option value="sem">Sem categoria</option>
        {opcoes.categorias.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
          </option>
        ))}
      </Select>
      <Select name="local" defaultValue={parametros.local} aria-label="Local">
        <option value="">Todos os locais</option>
        <option value="sem">Sem local</option>
        {opcoes.locais.map((l) => (
          <option key={l.id} value={l.id}>
            {l.nome}
          </option>
        ))}
      </Select>
      <Select name="setor" defaultValue={parametros.setor} aria-label="Setor">
        <option value="">Todos os setores</option>
        <option value="sem">Sem setor</option>
        {opcoes.setores.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nome}
          </option>
        ))}
      </Select>
      <Select name="status" defaultValue={parametros.status} aria-label="Status">
        <option value="">Todos os status</option>
        {STATUS.map((s) => (
          <option key={s.valor} value={s.valor}>
            {s.rotulo}
          </option>
        ))}
      </Select>
      <Select name="origem" defaultValue={parametros.origem} aria-label="Origem">
        <option value="">Todas as origens</option>
        {ORIGENS.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.rotulo}
          </option>
        ))}
      </Select>
      <Select name="conservacao" defaultValue={parametros.conservacao} aria-label="Conservação">
        <option value="">Toda conservação</option>
        <option value="sem">Conservação não informada</option>
        {CONSERVACOES.map((c) => (
          <option key={c.valor} value={c.valor}>
            {c.rotulo}
          </option>
        ))}
      </Select>
    </>
  );
}
