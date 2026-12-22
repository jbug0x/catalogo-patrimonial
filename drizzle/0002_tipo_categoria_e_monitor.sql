CREATE TYPE "public"."tipo_categoria" AS ENUM('geral', 'computador', 'monitor');--> statement-breakpoint
ALTER TABLE "categorias" ADD COLUMN "tipo" "tipo_categoria" DEFAULT 'geral' NOT NULL;--> statement-breakpoint
ALTER TABLE "computadores" ADD COLUMN "tem_monitor" boolean;--> statement-breakpoint
UPDATE "categorias" SET "tipo" = 'computador' WHERE sem_acento(lower("nome")) ~ '^(computador(es)?|desktops?|notebooks?|laptops?|pcs?)$';--> statement-breakpoint
UPDATE "categorias" SET "tipo" = 'monitor' WHERE sem_acento(lower("nome")) ~ '^(monitor(es)?|telas?|telas? secundarias?)$';--> statement-breakpoint
UPDATE "computadores" SET "tem_monitor" = true WHERE EXISTS (SELECT 1 FROM "computador_monitores" m WHERE m."computador_id" = "computadores"."bem_id");
