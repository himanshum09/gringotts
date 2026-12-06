ALTER TABLE "sessions" ADD COLUMN "revoked_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "idx_sessions_revoked_at" ON "sessions" USING btree ("revoked_at");