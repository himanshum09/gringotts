CREATE TABLE "budgets" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_identity_id" uuid NOT NULL,
	"category_id" uuid,
	"month" text NOT NULL,
	"amount" numeric(18, 2) NOT NULL,
	"currency" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_budgets_amount_positive" CHECK ("budgets"."amount" > 0),
	CONSTRAINT "chk_budgets_month_format" CHECK ("budgets"."month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_user_identity_id_user_identities_id_fk" FOREIGN KEY ("user_identity_id") REFERENCES "public"."user_identities"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_category_id_transaction_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."transaction_categories"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "idx_budgets_user_month" ON "budgets" USING btree ("user_identity_id","month");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_budgets_user_month_currency_overall" ON "budgets" USING btree ("user_identity_id","month","currency") WHERE "budgets"."category_id" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_budgets_user_month_currency_category" ON "budgets" USING btree ("user_identity_id","month","currency","category_id") WHERE "budgets"."category_id" IS NOT NULL;