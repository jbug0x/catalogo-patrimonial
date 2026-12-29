CREATE TABLE "aparencia" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"nome_sistema" text NOT NULL,
	"unidade" text NOT NULL,
	"instituicao" text NOT NULL,
	"instituicao_descricao" text NOT NULL,
	"orgao_superior" text NOT NULL,
	"orgao_superior_descricao" text NOT NULL,
	"cor_principal" text NOT NULL,
	"cor_rodape" text NOT NULL,
	"cor_destaque" text NOT NULL,
	"codigo_fonte" text NOT NULL,
	"logo" text,
	"logo_tipo" text,
	"logo_versao" text,
	"atualizado_por" uuid,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "aparencia_linha_unica" CHECK ("aparencia"."id" = 1)
);
--> statement-breakpoint
ALTER TABLE "aparencia" ADD CONSTRAINT "aparencia_atualizado_por_usuarios_id_fk" FOREIGN KEY ("atualizado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;