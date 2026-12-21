ALTER TABLE "services" ADD COLUMN "price_optional" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "services" SET "price_optional" = true WHERE "name" = 'NAF Website Development & Maintenance';
