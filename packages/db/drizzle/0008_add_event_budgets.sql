CREATE TYPE "public"."budget_period_type" AS ENUM('monthly', 'custom');--> statement-breakpoint
ALTER TABLE "budgets" DROP CONSTRAINT "chk_budgets_month_format";--> statement-breakpoint
DROP INDEX "uq_budgets_user_month_currency_overall";--> statement-breakpoint
DROP INDEX "uq_budgets_user_month_currency_category";--> statement-breakpoint
ALTER TABLE "budgets" ALTER COLUMN "month" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "budgets" ADD COLUMN "period_type" "budget_period_type" DEFAULT 'monthly' NOT NULL;--> statement-breakpoint
ALTER TABLE "budgets" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "budgets" ADD COLUMN "start_date" date;--> statement-breakpoint
ALTER TABLE "budgets" ADD COLUMN "end_date" date;--> statement-breakpoint
CREATE INDEX "idx_budgets_user_period_dates" ON "budgets" USING btree ("user_identity_id","period_type","start_date","end_date");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_budgets_user_month_currency_overall" ON "budgets" USING btree ("user_identity_id","month","currency") WHERE "budgets"."period_type" = 'monthly' AND "budgets"."category_id" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_budgets_user_month_currency_category" ON "budgets" USING btree ("user_identity_id","month","currency","category_id") WHERE "budgets"."period_type" = 'monthly' AND "budgets"."category_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "chk_budgets_period_consistency" CHECK (("budgets"."period_type" = 'monthly' AND "budgets"."month" IS NOT NULL AND "budgets"."start_date" IS NULL AND "budgets"."end_date" IS NULL) OR ("budgets"."period_type" = 'custom' AND "budgets"."month" IS NULL AND "budgets"."name" IS NOT NULL AND length(btrim("budgets"."name")) > 0 AND "budgets"."start_date" IS NOT NULL AND "budgets"."end_date" IS NOT NULL AND "budgets"."end_date" >= "budgets"."start_date"));--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "chk_budgets_month_format" CHECK ("budgets"."month" IS NULL OR "budgets"."month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');