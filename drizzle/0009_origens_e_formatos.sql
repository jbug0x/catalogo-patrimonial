CREATE TABLE "formatos_numero" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"prefixo" text DEFAULT '' NOT NULL,
	"tamanho_min" integer NOT NULL,
	"tamanho_max" integer NOT NULL,
	"aceita_letras" boolean DEFAULT false NOT NULL,
	"sufixo" text DEFAULT '' NOT NULL,
	"origem_id" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "formatos_numero_tamanho" CHECK ("formatos_numero"."tamanho_min" >= 1 and "formatos_numero"."tamanho_max" >= "formatos_numero"."tamanho_min")
);
--> statement-breakpoint
CREATE TABLE "origens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"cobra_serie" boolean DEFAULT true NOT NULL,
	"padrao" boolean DEFAULT false NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bens" ADD COLUMN "origem_id" uuid;--> statement-breakpoint
ALTER TABLE "formatos_numero" ADD CONSTRAINT "formatos_numero_origem_id_origens_id_fk" FOREIGN KEY ("origem_id") REFERENCES "public"."origens"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "formatos_numero_nome_unico" ON "formatos_numero" USING btree (lower("nome"));--> statement-breakpoint
CREATE UNIQUE INDEX "origens_nome_unico" ON "origens" USING btree (lower("nome"));--> statement-breakpoint
CREATE UNIQUE INDEX "origens_um_padrao" ON "origens" USING btree ("padrao") WHERE "origens"."padrao";--> statement-breakpoint
ALTER TABLE "bens" ADD CONSTRAINT "bens_origem_id_origens_id_fk" FOREIGN KEY ("origem_id") REFERENCES "public"."origens"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bens_origem_idx" ON "bens" USING btree ("origem_id");--> statement-breakpoint
-- Instalação nova: começa neutra, com uma origem só e sem formatos (qualquer número serve).
INSERT INTO "origens" ("nome", "padrao") SELECT 'Própria', true WHERE NOT EXISTS (SELECT 1 FROM "bens");--> statement-breakpoint
-- Instalação que já tem bens: as origens e os formatos que eram fixos no código viram cadastro.
INSERT INTO "origens" ("nome", "cobra_serie", "padrao")
SELECT v.nome, v.cobra, v.padrao FROM (VALUES
	('Procon', true, true),
	('Sebrae (cedido)', false, false),
	('Outro', true, false)
) AS v(nome, cobra, padrao) WHERE EXISTS (SELECT 1 FROM "bens");--> statement-breakpoint
INSERT INTO "formatos_numero" ("nome", "prefixo", "tamanho_min", "tamanho_max", "sufixo", "origem_id")
SELECT v.nome, v.prefixo, v.minimo, v.maximo, v.sufixo, o.id FROM (VALUES
	('Padrão (77 + 12 dígitos)', '77', 12, 12, '', null),
	('Com /S (ex.: 009903/S)', '', 6, 6, '/S', null),
	('Numeração antiga (5 a 7 dígitos)', '', 5, 7, '', null),
	('Sebrae (4 dígitos)', '', 4, 4, '', 'Sebrae (cedido)')
) AS v(nome, prefixo, minimo, maximo, sufixo, origem)
LEFT JOIN "origens" o ON o.nome = v.origem WHERE EXISTS (SELECT 1 FROM "bens");--> statement-breakpoint
UPDATE "bens" SET "origem_id" = o.id FROM "origens" o WHERE o.nome = CASE "bens"."origem"::text
	WHEN 'procon' THEN 'Procon'
	WHEN 'sebrae' THEN 'Sebrae (cedido)'
	ELSE 'Outro'
END;--> statement-breakpoint
ALTER TABLE "bens" ALTER COLUMN "origem_id" SET NOT NULL;
