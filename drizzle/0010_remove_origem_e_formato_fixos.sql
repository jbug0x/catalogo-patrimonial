ALTER TABLE "bem_numeros" DROP COLUMN "formato";--> statement-breakpoint
ALTER TABLE "bens" DROP COLUMN "origem";--> statement-breakpoint
DROP TYPE "public"."formato_numero";--> statement-breakpoint
DROP TYPE "public"."origem_bem";