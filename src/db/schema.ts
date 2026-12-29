import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgSequence,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------- enums

export const perfilEnum = pgEnum("perfil", ["administrador", "tecnico", "consulta"]);

export const conservacaoEnum = pgEnum("conservacao", ["otimo", "bom", "regular", "ruim", "inservivel"]);

export const statusBemEnum = pgEnum("status_bem", [
  "ativo",
  "guardado",
  "em_manutencao",
  "emprestado",
  "para_baixa",
  "baixado",
]);

export const tipoNumeroEnum = pgEnum("tipo_numero", ["principal", "secundario"]);

/**
 * O que muda nas regras e no formulário de cada categoria: bens de tipo "computador" têm
 * nome na rede, licença e monitores; os de tipo "monitor" podem ser ligados a um computador.
 */
export const tipoCategoriaEnum = pgEnum("tipo_categoria", ["geral", "computador", "monitor"]);

const criadoEm = () => timestamp("criado_em", { withTimezone: true }).notNull().defaultNow();
const atualizadoEm = () =>
  timestamp("atualizado_em", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

// ---------------------------------------------------------------- acesso

export const usuarios = pgTable(
  "usuarios",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nome: text("nome").notNull(),
    // Sempre gravado em minúsculas.
    login: text("login").notNull(),
    senhaHash: text("senha_hash").notNull(),
    perfil: perfilEnum("perfil").notNull().default("tecnico"),
    ativo: boolean("ativo").notNull().default(true),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [uniqueIndex("usuarios_login_unico").on(t.login)],
);

export const sessoes = pgTable(
  "sessoes",
  {
    // SHA-256 do token guardado no cookie: o token em si nunca vai para o banco.
    id: text("id").primaryKey(),
    usuarioId: uuid("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
    criadoEm: criadoEm(),
  },
  (t) => [index("sessoes_usuario_idx").on(t.usuarioId)],
);

// ---------------------------------------------------------------- cadastros de apoio

/** Unidade da organização responsável pelo bem (Administrativo, Jurídico…). */
export const setores = pgTable(
  "setores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nome: text("nome").notNull(),
    ativo: boolean("ativo").notNull().default(true),
    criadoEm: criadoEm(),
  },
  (t) => [uniqueIndex("setores_nome_unico").on(sql`lower(${t.nome})`)],
);

/** Lugar físico onde o bem está (Sala 101, Térreo, 5º andar…). */
export const locais = pgTable(
  "locais",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nome: text("nome").notNull(),
    ativo: boolean("ativo").notNull().default(true),
    criadoEm: criadoEm(),
  },
  (t) => [uniqueIndex("locais_nome_unico").on(sql`lower(${t.nome})`)],
);

export const categorias = pgTable(
  "categorias",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nome: text("nome").notNull(),
    tipo: tipoCategoriaEnum("tipo").notNull().default("geral"),
    ativo: boolean("ativo").notNull().default(true),
    criadoEm: criadoEm(),
  },
  (t) => [uniqueIndex("categorias_nome_unico").on(sql`lower(${t.nome})`)],
);

/** De quem é o bem: da própria instituição, cedido por outra… */
export const origens = pgTable(
  "origens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nome: text("nome").notNull(),
    // Computador e monitor desta origem precisam de número de série.
    cobraSerie: boolean("cobra_serie").notNull().default(true),
    // A que já vem escolhida no cadastro. Sempre há exatamente uma.
    padrao: boolean("padrao").notNull().default(false),
    ativo: boolean("ativo").notNull().default(true),
    criadoEm: criadoEm(),
  },
  (t) => [
    uniqueIndex("origens_nome_unico").on(sql`lower(${t.nome})`),
    uniqueIndex("origens_um_padrao").on(t.padrao).where(sql`${t.padrao}`),
  ],
);

/**
 * Formatos aceitos nos números de patrimônio: prefixo + miolo + sufixo. Número que não segue
 * nenhum vira pendência; sem nenhum formato cadastrado, qualquer número serve.
 */
export const formatosNumero = pgTable(
  "formatos_numero",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nome: text("nome").notNull(),
    prefixo: text("prefixo").notNull().default(""),
    // Quantos caracteres há entre o prefixo e o sufixo.
    tamanhoMin: integer("tamanho_min").notNull(),
    tamanhoMax: integer("tamanho_max").notNull(),
    // false = o miolo só tem dígitos.
    aceitaLetras: boolean("aceita_letras").notNull().default(false),
    sufixo: text("sufixo").notNull().default(""),
    // Vazio = vale para bens de qualquer origem.
    origemId: uuid("origem_id").references(() => origens.id, { onDelete: "restrict" }),
    criadoEm: criadoEm(),
  },
  (t) => [
    uniqueIndex("formatos_numero_nome_unico").on(sql`lower(${t.nome})`),
    check("formatos_numero_tamanho", sql`${t.tamanhoMin} >= 1 and ${t.tamanhoMax} >= ${t.tamanhoMin}`),
  ],
);

// ---------------------------------------------------------------- aparência

/**
 * Nome, textos, cores e logo da instituição que usa o sistema (Admin > Aparência). Uma linha
 * só; sem ela, vale o padrão de `lib/aparencia.ts`.
 */
export const aparencia = pgTable(
  "aparencia",
  {
    id: integer("id").primaryKey().default(1),
    nomeSistema: text("nome_sistema").notNull(),
    unidade: text("unidade").notNull(),
    instituicao: text("instituicao").notNull(),
    instituicaoDescricao: text("instituicao_descricao").notNull(),
    orgaoSuperior: text("orgao_superior").notNull(),
    orgaoSuperiorDescricao: text("orgao_superior_descricao").notNull(),
    corPrincipal: text("cor_principal").notNull(),
    corRodape: text("cor_rodape").notNull(),
    corDestaque: text("cor_destaque").notNull(),
    codigoFonte: text("codigo_fonte").notNull(),
    // Imagem pequena em base64: fica no banco para entrar no backup e aparecer antes do login.
    logo: text("logo"),
    logoTipo: text("logo_tipo"),
    // Parte do SHA-256 da imagem: muda o endereço quando a logo muda.
    logoVersao: text("logo_versao"),
    atualizadoPor: uuid("atualizado_por").references(() => usuarios.id, { onDelete: "set null" }),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [check("aparencia_linha_unica", sql`${t.id} = 1`)],
);

/** Configurações guardadas (aparência, origens e formatos) para usar, exportar e trocar. */
export const modelosConfiguracao = pgTable(
  "modelos_configuracao",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nome: text("nome").notNull(),
    // O mesmo conteúdo do arquivo exportado: ver lib/modelos.ts.
    dados: jsonb("dados").notNull(),
    criadoPor: uuid("criado_por").references(() => usuarios.id, { onDelete: "set null" }),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [uniqueIndex("modelos_configuracao_nome_unico").on(sql`lower(${t.nome})`)],
);

// ---------------------------------------------------------------- importação

export const importacoes = pgTable("importacoes", {
  id: uuid("id").primaryKey().defaultRandom(),
  nomeArquivo: text("nome_arquivo").notNull(),
  // SHA-256 do arquivo. O mesmo arquivo pode ser importado em partes (uma tabela agora, outra
  // depois); o que não pode é a mesma tabela duas vezes: ver `tabelas` no resumo.
  hashArquivo: text("hash_arquivo").notNull(),
  usuarioId: uuid("usuario_id").references(() => usuarios.id, { onDelete: "set null" }),
  // Contagens por aba e totais, para o relatório.
  resumo: jsonb("resumo").notNull(),
  criadoEm: criadoEm(),
}, (t) => [index("importacoes_hash_idx").on(t.hashArquivo)]);

// ---------------------------------------------------------------- bens

export const sequenciaCodigoBem = pgSequence("bens_codigo_seq", { startWith: 1 });

export const bens = pgTable(
  "bens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Identificador interno (vai na etiqueta QR). Também identifica os bens SEM PATRIMÔNIO.
    codigo: text("codigo")
      .notNull()
      .default(sql`'BEM-' || lpad(nextval('bens_codigo_seq')::text, 6, '0')`),
    descricao: text("descricao").notNull(),
    categoriaId: uuid("categoria_id").references(() => categorias.id, { onDelete: "restrict" }),
    marca: text("marca"),
    modelo: text("modelo"),
    // Alguém confirmou que o bem não tem número: deixa de ser pendência.
    semPatrimonio: boolean("sem_patrimonio").notNull().default(false),
    numSerie: text("num_serie"),
    origemId: uuid("origem_id")
      .notNull()
      .references(() => origens.id, { onDelete: "restrict" }),
    conservacao: conservacaoEnum("conservacao"),
    status: statusBemEnum("status").notNull().default("ativo"),
    localId: uuid("local_id").references(() => locais.id, { onDelete: "restrict" }),
    setorId: uuid("setor_id").references(() => setores.id, { onDelete: "restrict" }),
    observacao: text("observacao"),
    importacaoId: uuid("importacao_id").references(() => importacoes.id, { onDelete: "set null" }),
    criadoPor: uuid("criado_por").references(() => usuarios.id, { onDelete: "set null" }),
    atualizadoPor: uuid("atualizado_por").references(() => usuarios.id, { onDelete: "set null" }),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    uniqueIndex("bens_codigo_unico").on(t.codigo),
    index("bens_local_idx").on(t.localId),
    index("bens_setor_idx").on(t.setorId),
    index("bens_categoria_idx").on(t.categoriaId),
    index("bens_origem_idx").on(t.origemId),
  ],
);

/**
 * Números de patrimônio do bem, SEMPRE em texto. Um bem pode ter um principal e vários
 * secundários (números antigos). Não há índice único em `numero`: números repetidos na
 * planilha precisam entrar para aparecer nas pendências.
 */
export const bemNumeros = pgTable(
  "bem_numeros",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bemId: uuid("bem_id")
      .notNull()
      .references(() => bens.id, { onDelete: "cascade" }),
    numero: text("numero").notNull(),
    tipo: tipoNumeroEnum("tipo").notNull(),
    criadoEm: criadoEm(),
  },
  (t) => [
    index("bem_numeros_numero_idx").on(t.numero),
    uniqueIndex("bem_numeros_bem_numero_unico").on(t.bemId, t.numero),
    uniqueIndex("bem_numeros_um_principal").on(t.bemId).where(sql`${t.tipo} = 'principal'`),
  ],
);

/** Dados extras de bens que são computadores. */
export const computadores = pgTable(
  "computadores",
  {
    bemId: uuid("bem_id")
      .primaryKey()
      .references(() => bens.id, { onDelete: "cascade" }),
    nomeRede: text("nome_rede"),
    licenca: text("licenca"),
    // Texto livre: "1", "12", "Sem Guichê"…
    guiche: text("guiche"),
    // null = ninguém informou ainda (vira pendência).
    temMonitor: boolean("tem_monitor"),
    // O monitor secundário usa o mesmo patrimônio do computador: não precisa de cadastro próprio.
    monitorMesmoPatrimonio: boolean("monitor_mesmo_patrimonio").notNull().default(false),
    // O monitor secundário não tem plaqueta de patrimônio: não se cobra número nem cadastro.
    monitorSemPatrimonio: boolean("monitor_sem_patrimonio").notNull().default(false),
  },
  (t) => [index("computadores_nome_rede_idx").on(t.nomeRede)],
);

/**
 * Monitores ligados a um computador. `monitorId` fica vazio quando o número informado
 * não corresponde a exatamente um monitor cadastrado; o valor da planilha fica em
 * `valorOriginal` ("X", "7700000000"…).
 */
export const computadorMonitores = pgTable(
  "computador_monitores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    computadorId: uuid("computador_id")
      .notNull()
      .references(() => computadores.bemId, { onDelete: "cascade" }),
    monitorId: uuid("monitor_id").references(() => bens.id, { onDelete: "set null" }),
    valorOriginal: text("valor_original"),
    criadoEm: criadoEm(),
  },
  (t) => [
    index("computador_monitores_computador_idx").on(t.computadorId),
    index("computador_monitores_monitor_idx").on(t.monitorId),
  ],
);

export const fotosBem = pgTable(
  "fotos_bem",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bemId: uuid("bem_id")
      .notNull()
      .references(() => bens.id, { onDelete: "cascade" }),
    // Chaves do arquivo (R2 ou pasta local): foto (até 1600px) e miniatura (400px).
    chave: text("chave").notNull(),
    chaveMiniatura: text("chave_miniatura").notNull(),
    criadoPor: uuid("criado_por").references(() => usuarios.id, { onDelete: "set null" }),
    criadoEm: criadoEm(),
  },
  (t) => [index("fotos_bem_bem_idx").on(t.bemId), uniqueIndex("fotos_bem_chave_unica").on(t.chave)],
);

export const movimentacoes = pgTable(
  "movimentacoes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bemId: uuid("bem_id")
      .notNull()
      .references(() => bens.id, { onDelete: "cascade" }),
    usuarioId: uuid("usuario_id").references(() => usuarios.id, { onDelete: "set null" }),
    deLocalId: uuid("de_local_id").references(() => locais.id, { onDelete: "restrict" }),
    paraLocalId: uuid("para_local_id").references(() => locais.id, { onDelete: "restrict" }),
    deSetorId: uuid("de_setor_id").references(() => setores.id, { onDelete: "restrict" }),
    paraSetorId: uuid("para_setor_id").references(() => setores.id, { onDelete: "restrict" }),
    motivo: text("motivo").notNull(),
    criadoEm: criadoEm(),
  },
  (t) => [index("movimentacoes_bem_idx").on(t.bemId)],
);

/** Uma linha da planilha importada, guardada como veio, ligada ao bem que gerou. */
export const importacaoLinhas = pgTable(
  "importacao_linhas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    importacaoId: uuid("importacao_id")
      .notNull()
      .references(() => importacoes.id, { onDelete: "cascade" }),
    aba: text("aba").notNull(),
    linha: integer("linha").notNull(),
    dados: jsonb("dados").notNull(),
    // O que a importação fez de diferente do valor literal (ex.: "NÃO INFORMADO" → sem local).
    observacoes: jsonb("observacoes").$type<string[]>().notNull().default([]),
    bemId: uuid("bem_id").references(() => bens.id, { onDelete: "set null" }),
  },
  (t) => [
    index("importacao_linhas_importacao_idx").on(t.importacaoId),
    index("importacao_linhas_bem_idx").on(t.bemId),
  ],
);

// ---------------------------------------------------------------- auditoria

/** Trilha de tudo que muda no sistema: quem, quando, de onde, antes e depois. */
export const auditoria = pgTable(
  "auditoria",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    usuarioId: uuid("usuario_id").references(() => usuarios.id, { onDelete: "set null" }),
    entidade: text("entidade").notNull(), // "bem", "usuario", "setor"…
    entidadeId: text("entidade_id"),
    acao: text("acao").notNull(), // "criar", "editar", "mover", "importar"…
    antes: jsonb("antes"),
    depois: jsonb("depois"),
    ip: text("ip"),
    criadoEm: criadoEm(),
  },
  (t) => [
    index("auditoria_entidade_idx").on(t.entidade, t.entidadeId),
    index("auditoria_criado_em_idx").on(t.criadoEm),
  ],
);

// ---------------------------------------------------------------- tipos

export type Usuario = typeof usuarios.$inferSelect;
export type Perfil = (typeof perfilEnum.enumValues)[number];
export type Conservacao = (typeof conservacaoEnum.enumValues)[number];
export type StatusBem = (typeof statusBemEnum.enumValues)[number];
export type TipoCategoria = (typeof tipoCategoriaEnum.enumValues)[number];
