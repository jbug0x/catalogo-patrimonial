ALTER TABLE "importacoes" DROP CONSTRAINT "importacoes_hash_arquivo_unique";--> statement-breakpoint
CREATE INDEX "importacoes_hash_idx" ON "importacoes" USING btree ("hash_arquivo");