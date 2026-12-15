import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const perfilEnum = pgEnum("perfil", ["admin", "operador"]);

export const estadoItemEnum = pgEnum("estado_item", [
  "novo",
  "bom",
  "regular",
  "ruim",
  "inservivel",
]);

export const acaoHistoricoEnum = pgEnum("acao_historico", [
  "criado",
  "editado",
  "movido",
  "foto_adicionada",
  "foto_removida",
]);

const criadoEm = () =>
  timestamp("criado_em", { withTimezone: true }).notNull().defaultNow();
const atualizadoEm = () =>
  timestamp("atualizado_em", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const usuarios = pgTable(
  "usuarios",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nome: text("nome").notNull(),
    // Sempre gravado em minúsculas.
    login: text("login").notNull(),
    senhaHash: text("senha_hash").notNull(),
    perfil: perfilEnum("perfil").notNull().default("operador"),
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

export const salas = pgTable(
  "salas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    setorId: uuid("setor_id")
      .notNull()
      .references(() => setores.id, { onDelete: "restrict" }),
    nome: text("nome").notNull(),
    ativo: boolean("ativo").notNull().default(true),
    criadoEm: criadoEm(),
  },
  (t) => [
    uniqueIndex("salas_nome_unico_no_setor").on(t.setorId, sql`lower(${t.nome})`),
  ],
);

export const itens = pgTable(
  "itens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    numPatrimonio: text("num_patrimonio").notNull(),
    numSerie: text("num_serie"),
    descricao: text("descricao").notNull(),
    categoria: text("categoria"),
    estado: estadoItemEnum("estado").notNull(),
    observacao: text("observacao"),
    salaId: uuid("sala_id")
      .notNull()
      .references(() => salas.id, { onDelete: "restrict" }),
    criadoPor: uuid("criado_por")
      .notNull()
      .references(() => usuarios.id, { onDelete: "restrict" }),
    atualizadoPor: uuid("atualizado_por")
      .notNull()
      .references(() => usuarios.id, { onDelete: "restrict" }),
    criadoEm: criadoEm(),
    atualizadoEm: atualizadoEm(),
  },
  (t) => [
    uniqueIndex("itens_num_patrimonio_unico").on(t.numPatrimonio),
    index("itens_sala_idx").on(t.salaId),
    index("itens_num_serie_idx").on(t.numSerie),
  ],
);

export const fotosItem = pgTable(
  "fotos_item",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    itemId: uuid("item_id")
      .notNull()
      .references(() => itens.id, { onDelete: "cascade" }),
    // Chaves do arquivo (R2 ou pasta local): foto (até 1600px) e miniatura (400px).
    chave: text("chave").notNull(),
    chaveMiniatura: text("chave_miniatura").notNull(),
    criadoPor: uuid("criado_por")
      .notNull()
      .references(() => usuarios.id, { onDelete: "restrict" }),
    criadoEm: criadoEm(),
  },
  (t) => [
    index("fotos_item_item_idx").on(t.itemId),
    uniqueIndex("fotos_item_chave_unica").on(t.chave),
  ],
);

export const historico = pgTable(
  "historico",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    itemId: uuid("item_id")
      .notNull()
      .references(() => itens.id, { onDelete: "cascade" }),
    usuarioId: uuid("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "restrict" }),
    acao: acaoHistoricoEnum("acao").notNull(),
    // Ex.: { "sala": { "de": "...", "para": "..." } }
    detalhes: jsonb("detalhes"),
    criadoEm: criadoEm(),
  },
  (t) => [index("historico_item_idx").on(t.itemId)],
);

export type Usuario = typeof usuarios.$inferSelect;
export type Perfil = (typeof perfilEnum.enumValues)[number];
export type EstadoItem = (typeof estadoItemEnum.enumValues)[number];
