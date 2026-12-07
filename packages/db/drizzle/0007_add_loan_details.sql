CREATE TABLE "loan_details" (
	"id" uuid PRIMARY KEY NOT NULL,
	"financial_account_id" uuid NOT NULL,
	"user_identity_id" uuid NOT NULL,
	"principal_amount" numeric(18, 2) NOT NULL,
	"interest_rate" numeric(5, 2) NOT NULL,
	"emi_amount" numeric(18, 2) NOT NULL,
	"tenure_months" integer NOT NULL,
	"start_date" date NOT NULL,
	"next_due_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "loan_details_financial_account_id_unique" UNIQUE("financial_account_id"),
	CONSTRAINT "chk_loan_details_principal_positive" CHECK ("loan_details"."principal_amount" > 0),
	CONSTRAINT "chk_loan_details_interest_rate_range" CHECK ("loan_details"."interest_rate" >= 0 AND "loan_details"."interest_rate" <= 100),
	CONSTRAINT "chk_loan_details_emi_positive" CHECK ("loan_details"."emi_amount" > 0),
	CONSTRAINT "chk_loan_details_tenure_positive" CHECK ("loan_details"."tenure_months" > 0)
);
--> statement-breakpoint
ALTER TABLE "loan_details" ADD CONSTRAINT "loan_details_financial_account_id_financial_accounts_id_fk" FOREIGN KEY ("financial_account_id") REFERENCES "public"."financial_accounts"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "loan_details" ADD CONSTRAINT "loan_details_user_identity_id_user_identities_id_fk" FOREIGN KEY ("user_identity_id") REFERENCES "public"."user_identities"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "idx_loan_details_user_due" ON "loan_details" USING btree ("user_identity_id","next_due_date");