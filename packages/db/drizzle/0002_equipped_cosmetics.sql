ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "equipped_cosmetics" jsonb DEFAULT '{}'::jsonb NOT NULL;
