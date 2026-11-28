ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "unlocked_cosmetics" jsonb DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "mission_progress" jsonb DEFAULT '{}'::jsonb NOT NULL;
