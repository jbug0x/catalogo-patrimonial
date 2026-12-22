// Detecção de pendências: regras puras sobre uma lista de bens. A mesma função serve
// para a prévia da importação (antes de gravar) e para o painel (bens do banco).
import type { FormatoNumero, OrigemBem, StatusBem, TipoCategoria } from "@/db/schema";
import { normalizarTexto, sugerirNumeroPadrao } from "./patrimonio";

export type BemParaPendencias = {
  /** uuid do bem, ou um id provisório na prévia da importação. */
  id: string;
  /** Como o bem aparece nas listas: "PCTESTE04", "PC Itautec (Sala GTI)"… */
  rotulo: string;
  categoria: string | null;
  tipo: TipoCategoria;
  origem: OrigemBem;
  status: StatusBem;
  numSerie: string | null;
  /** Marcado como "não tem patrimônio": a falta do número não é cobrada. */
  semPatrimonio: boolean;
  temLocal: boolean;
  temSetor: boolean;
  temConservacao: boolean;
  numeros: { numero: string; tipo: "principal" | "secundario"; formato: FormatoNumero }[];
  computador: null | {
    nomeRede: string | null;
    licenca: string | null;
    /** null = ninguém informou se tem ou não. */
    temMonitor: boolean | null;
    /** O monitor usa o patrimônio do computador: não se cobra cadastro nem número dele. */
    monitorMesmoPatrimonio: boolean;
    /** O monitor está sem plaqueta: também não se cobra. */
    monitorSemPatrimonio: boolean;
    monitores: { monitorId: string | null; valorOriginal: string | null }[];
  };
};

export const TIPOS_PENDENCIA = {
  numero_repetido: "Número de patrimônio repetido",
  serie_repetida: "Número de série repetido",
  numero_fora_padrao: "Número fora do padrão",
  sem_patrimonio: "Sem número de patrimônio",
  sem_serie: "Monitor sem número de série ou outro código",
  sem_setor: "Sem setor",
  sem_localizacao: "Sem localização",
  sem_conservacao: "Sem estado de conservação",
  computador_sem_licenca: "Computador sem licença",
  computador_sem_serie: "Computador sem número de série",
  computador_monitor_nao_informado: "Computador: falta informar se tem monitor secundário",
  computador_sem_monitor: "Computador com monitor secundário não cadastrado",
  monitor_nao_identificado: "Monitor não identificado",
  monitor_nao_encontrado: "Monitor informado não encontrado",
  monitor_ambiguo: "Monitor informado corresponde a mais de um bem",
  monitor_em_varios_computadores: "Monitor ligado a mais de um computador",
  serie_fora_padrao: "Número de série diferente dos demais",
} as const;

export type TipoPendencia = keyof typeof TIPOS_PENDENCIA;

export type Pendencia = {
  tipo: TipoPendencia;
  /** Identifica a pendência de forma estável (para marcar como conferida no futuro). */
  chave: string;
  descricao: string;
  bemIds: string[];
  numero?: string;
  sugestao?: string;
};

/** Bem cedido pelo Sebrae não precisa de número de série. */
export const cobraSerie = (origem: OrigemBem) => origem !== "sebrae";

const ehMonitor = (b: BemParaPendencias) => b.tipo === "monitor";
const ativo = (b: BemParaPendencias) => b.status !== "baixado";
/** Valores da coluna Monitor que dizem "tem monitor, mas não sei qual". */
export const ehMonitorSemNumero = (v: string) => !v || v === "X" || v === "x" || /^sem patrimonio\.?$/.test(normalizarTexto(v));

function chave(tipo: TipoPendencia, ...partes: (string | undefined)[]) {
  return [tipo, ...partes.map((p) => p ?? "")].join(":");
}

export function detectarPendencias(bens: BemParaPendencias[]): Pendencia[] {
  const pendencias: Pendencia[] = [];
  const porId = new Map(bens.map((b) => [b.id, b]));
  const porNumero = new Map<string, BemParaPendencias[]>();
  for (const b of bens) {
    for (const n of new Set(b.numeros.map((x) => x.numero))) {
      const lista = porNumero.get(n) ?? [];
      lista.push(b);
      porNumero.set(n, lista);
    }
  }
  const descreverBem = (b: BemParaPendencias) => (b.categoria ? `${b.rotulo} [${b.categoria}]` : b.rotulo);

  // 1. Mesmo número em mais de um bem.
  for (const [numero, lista] of porNumero) {
    if (lista.length < 2) continue;
    // Computador e monitor que dividem o patrimônio de propósito.
    if (lista.length === 2 && lista.some((b) => b.computador?.monitorMesmoPatrimonio) && lista.some(ehMonitor)) continue;
    pendencias.push({
      tipo: "numero_repetido",
      chave: chave("numero_repetido", numero),
      numero,
      bemIds: lista.map((b) => b.id),
      descricao: `${numero} aparece em ${lista.length} bens: ${lista.map(descreverBem).join("; ")}.`,
    });
  }

  // Mesma série em mais de um bem.
  const porSerie = new Map<string, BemParaPendencias[]>();
  for (const b of bens) {
    const s = b.numSerie?.trim().toUpperCase();
    if (s) porSerie.set(s, [...(porSerie.get(s) ?? []), b]);
  }
  for (const [serie, lista] of porSerie) {
    if (lista.length < 2) continue;
    pendencias.push({
      tipo: "serie_repetida",
      chave: chave("serie_repetida", serie),
      bemIds: lista.map((b) => b.id),
      descricao: `A série ${serie} aparece em ${lista.length} bens: ${lista.map(descreverBem).join("; ")}.`,
    });
  }

  for (const b of bens) {
    if (!ativo(b)) continue;
    const falta = (tipo: TipoPendencia, descricao: string) =>
      pendencias.push({ tipo, chave: chave(tipo, b.id), bemIds: [b.id], descricao });

    // 2. Formato fora do padrão.
    for (const n of b.numeros) {
      if (n.formato !== "fora_padrao") continue;
      const provavel = sugerirNumeroPadrao(n.numero);
      let sugestao: string | undefined;
      if (provavel) {
        const existentes = (porNumero.get(provavel) ?? []).filter((x) => x.id !== b.id);
        sugestao = existentes.length
          ? `Talvez seja ${provavel}, mas esse número já está em: ${existentes.map(descreverBem).join("; ")}.`
          : `Talvez seja ${provavel} (nenhum outro bem usa esse número).`;
      }
      pendencias.push({
        tipo: "numero_fora_padrao",
        chave: chave("numero_fora_padrao", n.numero, b.id),
        numero: n.numero,
        bemIds: [b.id],
        descricao: n.numero.startsWith("77")
          ? `${descreverBem(b)}: o número ${n.numero} tem ${n.numero.length} dígitos (o padrão tem 14).`
          : `${descreverBem(b)}: o número ${n.numero} não segue nenhum formato aceito.`,
        sugestao,
      });
    }

    // 3. Sem número, e ninguém confirmou que não tem.
    if (!b.semPatrimonio && !b.numeros.some((n) => n.tipo === "principal")) {
      pendencias.push({
        tipo: "sem_patrimonio",
        chave: chave("sem_patrimonio", b.id),
        bemIds: [b.id],
        descricao: `${descreverBem(b)} não tem número de patrimônio.`,
      });
    }

    // 4. Sem localização.
    if (!b.temLocal) {
      pendencias.push({
        tipo: "sem_localizacao",
        chave: chave("sem_localizacao", b.id),
        bemIds: [b.id],
        descricao: `${descreverBem(b)} não tem localização.`,
      });
    }

    if (!b.temSetor) falta("sem_setor", `${descreverBem(b)} não tem setor.`);
    if (!b.temConservacao) falta("sem_conservacao", `${descreverBem(b)} não tem estado de conservação.`);
    // Só monitor e computador precisam de série, e os cedidos pelo Sebrae não. No monitor, outro número também serve; no computador, não (abaixo).
    if (cobraSerie(b.origem) && ehMonitor(b) && !b.numSerie && !b.numeros.some((n) => n.tipo === "secundario")) {
      falta("sem_serie", `${descreverBem(b)} não tem número de série nem outro código.`);
    }

    // 5. Computadores.
    const pc = b.computador;
    if (!pc) continue;
    // Só cobra licença de quem está na rede; computador guardado não usa.
    if (pc.nomeRede && !pc.licenca) {
      pendencias.push({
        tipo: "computador_sem_licenca",
        chave: chave("computador_sem_licenca", b.id),
        bemIds: [b.id],
        descricao: `${b.rotulo} não tem licença informada.`,
      });
    }
    if (cobraSerie(b.origem) && !b.numSerie) {
      pendencias.push({
        tipo: "computador_sem_serie",
        chave: chave("computador_sem_serie", b.id),
        bemIds: [b.id],
        descricao: `${b.rotulo} não tem número de série.`,
      });
    }
    if (pc.monitores.length === 0 && pc.temMonitor === null) {
      falta("computador_monitor_nao_informado", `${b.rotulo}: não foi informado se tem monitor secundário.`);
    } else if (pc.monitores.length === 0 && pc.temMonitor && !pc.monitorMesmoPatrimonio && !pc.monitorSemPatrimonio) {
      falta("computador_sem_monitor", `${b.rotulo} tem monitor secundário, mas ele não foi cadastrado.`);
    }
    for (const m of pc.monitores) {
      if (m.monitorId) continue;
      const valor = (m.valorOriginal ?? "").trim();
      if (ehMonitorSemNumero(valor)) {
        pendencias.push({
          tipo: "monitor_nao_identificado",
          chave: chave("monitor_nao_identificado", b.id, valor),
          bemIds: [b.id],
          descricao: `${b.rotulo}: foi indicado um monitor ("${valor || "vazio"}"), mas sem número de patrimônio.`,
        });
        continue;
      }
      const iguais = porNumero.get(valor) ?? [];
      const monitores = iguais.filter(ehMonitor);
      if (monitores.length > 1) {
        pendencias.push({
          tipo: "monitor_ambiguo",
          chave: chave("monitor_ambiguo", b.id, valor),
          numero: valor,
          bemIds: [b.id, ...monitores.map((x) => x.id)],
          descricao: `${b.rotulo}: o monitor ${valor} corresponde a ${monitores.length} bens: ${monitores.map(descreverBem).join("; ")}.`,
        });
        continue;
      }
      const outros = iguais.filter((x) => !ehMonitor(x));
      let motivo = "nenhum monitor cadastrado tem esse número";
      if (outros.length) motivo = `o número é de: ${outros.map(descreverBem).join("; ")}`;
      else if (monitores.length === 1) motivo = `existe o monitor ${descreverBem(monitores[0])}, mas o vínculo não foi feito`;
      const provavel = sugerirNumeroPadrao(valor);
      const candidato = provavel ? (porNumero.get(provavel) ?? []).filter(ehMonitor) : [];
      pendencias.push({
        tipo: "monitor_nao_encontrado",
        chave: chave("monitor_nao_encontrado", b.id, valor),
        numero: valor,
        bemIds: [b.id, ...outros.map((x) => x.id)],
        descricao: `${b.rotulo}: monitor ${valor} — ${motivo}.`,
        sugestao:
          candidato.length === 1 ? `Talvez seja ${provavel}: ${descreverBem(candidato[0])}.` : undefined,
      });
    }
  }

  // 6. Um monitor ligado a vários computadores.
  const computadoresDoMonitor = new Map<string, string[]>();
  for (const b of bens) {
    for (const m of b.computador?.monitores ?? []) {
      if (!m.monitorId) continue;
      computadoresDoMonitor.set(m.monitorId, [...(computadoresDoMonitor.get(m.monitorId) ?? []), b.id]);
    }
  }
  for (const [monitorId, pcs] of computadoresDoMonitor) {
    if (pcs.length < 2) continue;
    const monitor = porId.get(monitorId);
    pendencias.push({
      tipo: "monitor_em_varios_computadores",
      chave: chave("monitor_em_varios_computadores", monitorId),
      bemIds: [monitorId, ...pcs],
      descricao: `${monitor ? descreverBem(monitor) : "Monitor"} está ligado a ${pcs.length} computadores: ${pcs
        .map((id) => porId.get(id)?.rotulo ?? "?")
        .join(", ")}.`,
    });
  }

  // 7. Número de série com tamanho diferente dos outros do mesmo grupo (mesma categoria e
  //    mesmo começo, ex.: GNSO7XA + 6 dígitos). Só vale para grupos com 5 ou mais séries.
  const grupos = new Map<string, BemParaPendencias[]>();
  for (const b of bens) {
    const s = b.numSerie?.trim();
    if (!s || s.length < 6 || !ativo(b)) continue;
    const g = `${normalizarTexto(b.categoria ?? "")}|${s.slice(0, 4).toUpperCase()}`;
    grupos.set(g, [...(grupos.get(g) ?? []), b]);
  }
  for (const lista of grupos.values()) {
    if (lista.length < 5) continue;
    const porTamanho = new Map<number, number>();
    for (const b of lista) porTamanho.set(b.numSerie!.trim().length, (porTamanho.get(b.numSerie!.trim().length) ?? 0) + 1);
    const [tamanhoComum, qtd] = [...porTamanho].sort((a, b) => b[1] - a[1])[0];
    if (qtd / lista.length < 0.8) continue; // sem um padrão claro
    for (const b of lista) {
      const s = b.numSerie!.trim();
      if (s.length === tamanhoComum) continue;
      pendencias.push({
        tipo: "serie_fora_padrao",
        chave: chave("serie_fora_padrao", b.id, s),
        bemIds: [b.id],
        descricao: `${descreverBem(b)}: a série ${s} tem ${s.length} caracteres; as outras ${qtd} do grupo têm ${tamanhoComum}.`,
      });
    }
  }

  return pendencias;
}

/** Contagem por tipo, na ordem de TIPOS_PENDENCIA. */
export function resumirPendencias(pendencias: Pendencia[]) {
  return (Object.keys(TIPOS_PENDENCIA) as TipoPendencia[])
    .map((tipo) => ({ tipo, rotulo: TIPOS_PENDENCIA[tipo], total: pendencias.filter((p) => p.tipo === tipo).length }))
    .filter((r) => r.total > 0);
}
