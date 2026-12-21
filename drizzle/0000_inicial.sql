CREATE TYPE "public"."conservacao" AS ENUM('otimo', 'bom', 'regular', 'ruim', 'inservivel');--> statement-breakpoint
CREATE TYPE "public"."formato_numero" AS ENUM('padrao', 'sufixo_s', 'antigo', 'sebrae', 'fora_padrao');--> statement-breakpoint
CREATE TYPE "public"."origem_bem" AS ENUM('procon', 'sebrae', 'outro');--> statement-breakpoint
CREATE TYPE "public"."perfil" AS ENUM('administrador', 'tecnico', 'consulta');--> statement-breakpoint
CREATE TYPE "public"."status_bem" AS ENUM('ativo', 'em_manutencao', 'emprestado', 'para_baixa', 'baixado');--> statement-breakpoint
CREATE TYPE "public"."tipo_numero" AS ENUM('principal', 'secundario');--> statement-breakpoint
CREATE SEQUENCE "public"."bens_codigo_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "auditoria" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid,
	"entidade" text NOT NULL,
	"entidade_id" text,
	"acao" text NOT NULL,
	"antes" jsonb,
	"depois" jsonb,
	"ip" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bem_numeros" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bem_id" uuid NOT NULL,
	"numero" text NOT NULL,
	"tipo" "tipo_numero" NOT NULL,
	"formato" "formato_numero" NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo" text DEFAULT 'BEM-' || lpad(nextval('bens_codigo_seq')::text, 6, '0') NOT NULL,
	"descricao" text NOT NULL,
	"categoria_id" uuid,
	"marca" text,
	"modelo" text,
	"num_serie" text,
	"origem" "origem_bem" DEFAULT 'procon' NOT NULL,
	"conservacao" "conservacao",
	"status" "status_bem" DEFAULT 'ativo' NOT NULL,
	"local_id" uuid,
	"setor_id" uuid,
	"observacao" text,
	"importacao_id" uuid,
	"criado_por" uuid,
	"atualizado_por" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "categorias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "computador_monitores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"computador_id" uuid NOT NULL,
	"monitor_id" uuid,
	"valor_original" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "computadores" (
	"bem_id" uuid PRIMARY KEY NOT NULL,
	"nome_rede" text,
	"licenca" text,
	"guiche" text
);
--> statement-breakpoint
CREATE TABLE "fotos_bem" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bem_id" uuid NOT NULL,
	"chave" text NOT NULL,
	"chave_miniatura" text NOT NULL,
	"criado_por" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "importacao_linhas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"importacao_id" uuid NOT NULL,
	"aba" text NOT NULL,
	"linha" integer NOT NULL,
	"dados" jsonb NOT NULL,
	"observacoes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"bem_id" uuid
);
--> statement-breakpoint
CREATE TABLE "importacoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome_arquivo" text NOT NULL,
	"hash_arquivo" text NOT NULL,
	"usuario_id" uuid,
	"resumo" jsonb NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "importacoes_hash_arquivo_unique" UNIQUE("hash_arquivo")
);
--> statement-breakpoint
CREATE TABLE "locais" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "movimentacoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bem_id" uuid NOT NULL,
	"usuario_id" uuid,
	"de_local_id" uuid,
	"para_local_id" uuid,
	"de_setor_id" uuid,
	"para_setor_id" uuid,
	"motivo" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessoes" (
	"id" text PRIMARY KEY NOT NULL,
	"usuario_id" uuid NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "setores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"login" text NOT NULL,
	"senha_hash" text NOT NULL,
	"perfil" "perfil" DEFAULT 'tecnico' NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bem_numeros" ADD CONSTRAINT "bem_numeros_bem_id_bens_id_fk" FOREIGN KEY ("bem_id") REFERENCES "public"."bens"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bens" ADD CONSTRAINT "bens_categoria_id_categorias_id_fk" FOREIGN KEY ("categoria_id") REFERENCES "public"."categorias"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bens" ADD CONSTRAINT "bens_local_id_locais_id_fk" FOREIGN KEY ("local_id") REFERENCES "public"."locais"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bens" ADD CONSTRAINT "bens_setor_id_setores_id_fk" FOREIGN KEY ("setor_id") REFERENCES "public"."setores"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bens" ADD CONSTRAINT "bens_importacao_id_importacoes_id_fk" FOREIGN KEY ("importacao_id") REFERENCES "public"."importacoes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bens" ADD CONSTRAINT "bens_criado_por_usuarios_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bens" ADD CONSTRAINT "bens_atualizado_por_usuarios_id_fk" FOREIGN KEY ("atualizado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "computador_monitores" ADD CONSTRAINT "computador_monitores_computador_id_computadores_bem_id_fk" FOREIGN KEY ("computador_id") REFERENCES "public"."computadores"("bem_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "computador_monitores" ADD CONSTRAINT "computador_monitores_monitor_id_bens_id_fk" FOREIGN KEY ("monitor_id") REFERENCES "public"."bens"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "computadores" ADD CONSTRAINT "computadores_bem_id_bens_id_fk" FOREIGN KEY ("bem_id") REFERENCES "public"."bens"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fotos_bem" ADD CONSTRAINT "fotos_bem_bem_id_bens_id_fk" FOREIGN KEY ("bem_id") REFERENCES "public"."bens"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fotos_bem" ADD CONSTRAINT "fotos_bem_criado_por_usuarios_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "importacao_linhas" ADD CONSTRAINT "importacao_linhas_importacao_id_importacoes_id_fk" FOREIGN KEY ("importacao_id") REFERENCES "public"."importacoes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "importacao_linhas" ADD CONSTRAINT "importacao_linhas_bem_id_bens_id_fk" FOREIGN KEY ("bem_id") REFERENCES "public"."bens"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "importacoes" ADD CONSTRAINT "importacoes_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimentacoes" ADD CONSTRAINT "movimentacoes_bem_id_bens_id_fk" FOREIGN KEY ("bem_id") REFERENCES "public"."bens"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimentacoes" ADD CONSTRAINT "movimentacoes_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimentacoes" ADD CONSTRAINT "movimentacoes_de_local_id_locais_id_fk" FOREIGN KEY ("de_local_id") REFERENCES "public"."locais"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimentacoes" ADD CONSTRAINT "movimentacoes_para_local_id_locais_id_fk" FOREIGN KEY ("para_local_id") REFERENCES "public"."locais"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimentacoes" ADD CONSTRAINT "movimentacoes_de_setor_id_setores_id_fk" FOREIGN KEY ("de_setor_id") REFERENCES "public"."setores"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimentacoes" ADD CONSTRAINT "movimentacoes_para_setor_id_setores_id_fk" FOREIGN KEY ("para_setor_id") REFERENCES "public"."setores"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessoes" ADD CONSTRAINT "sessoes_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auditoria_entidade_idx" ON "auditoria" USING btree ("entidade","entidade_id");--> statement-breakpoint
CREATE INDEX "auditoria_criado_em_idx" ON "auditoria" USING btree ("criado_em");--> statement-breakpoint
CREATE INDEX "bem_numeros_numero_idx" ON "bem_numeros" USING btree ("numero");--> statement-breakpoint
CREATE UNIQUE INDEX "bem_numeros_bem_numero_unico" ON "bem_numeros" USING btree ("bem_id","numero");--> statement-breakpoint
CREATE UNIQUE INDEX "bem_numeros_um_principal" ON "bem_numeros" USING btree ("bem_id") WHERE "bem_numeros"."tipo" = 'principal';--> statement-breakpoint
CREATE UNIQUE INDEX "bens_codigo_unico" ON "bens" USING btree ("codigo");--> statement-breakpoint
CREATE INDEX "bens_local_idx" ON "bens" USING btree ("local_id");--> statement-breakpoint
CREATE INDEX "bens_setor_idx" ON "bens" USING btree ("setor_id");--> statement-breakpoint
CREATE INDEX "bens_categoria_idx" ON "bens" USING btree ("categoria_id");--> statement-breakpoint
CREATE UNIQUE INDEX "categorias_nome_unico" ON "categorias" USING btree (lower("nome"));--> statement-breakpoint
CREATE INDEX "computador_monitores_computador_idx" ON "computador_monitores" USING btree ("computador_id");--> statement-breakpoint
CREATE INDEX "computador_monitores_monitor_idx" ON "computador_monitores" USING btree ("monitor_id");--> statement-breakpoint
CREATE INDEX "computadores_nome_rede_idx" ON "computadores" USING btree ("nome_rede");--> statement-breakpoint
CREATE INDEX "fotos_bem_bem_idx" ON "fotos_bem" USING btree ("bem_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fotos_bem_chave_unica" ON "fotos_bem" USING btree ("chave");--> statement-breakpoint
CREATE INDEX "importacao_linhas_importacao_idx" ON "importacao_linhas" USING btree ("importacao_id");--> statement-breakpoint
CREATE INDEX "importacao_linhas_bem_idx" ON "importacao_linhas" USING btree ("bem_id");--> statement-breakpoint
CREATE UNIQUE INDEX "locais_nome_unico" ON "locais" USING btree (lower("nome"));--> statement-breakpoint
CREATE INDEX "movimentacoes_bem_idx" ON "movimentacoes" USING btree ("bem_id");--> statement-breakpoint
CREATE INDEX "sessoes_usuario_idx" ON "sessoes" USING btree ("usuario_id");--> statement-breakpoint
CREATE UNIQUE INDEX "setores_nome_unico" ON "setores" USING btree (lower("nome"));--> statement-breakpoint
CREATE UNIQUE INDEX "usuarios_login_unico" ON "usuarios" USING btree ("login");