ALTER TABLE "fotos_item" ADD COLUMN "chave_miniatura" text NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "fotos_item_chave_unica" ON "fotos_item" USING btree ("chave");