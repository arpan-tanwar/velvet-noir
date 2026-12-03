-- Wave 4A: persistent session tokens, account link/recovery, VIP pass & daily wheel state.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "session_token_hash" text;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "account_handle" varchar(24);
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "pin_hash" text;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "recovery_code_hash" text;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "vip_pass_tier" varchar(16) DEFAULT 'bronze' NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "daily_streak" integer DEFAULT 0 NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "last_wheel_spin_at" bigint;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "xp_boost_until" bigint;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "xp_boost_multiplier" integer DEFAULT 1 NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "users_account_handle_unique" ON "users" ("account_handle");
CREATE INDEX IF NOT EXISTS "users_recovery_code_hash_idx" ON "users" ("recovery_code_hash");
