CREATE TABLE IF NOT EXISTS "room_tiers" (
  "id" varchar(32) PRIMARY KEY NOT NULL,
  "name" varchar(64) NOT NULL,
  "required_level" integer NOT NULL,
  "min_bankroll" bigint NOT NULL,
  "min_stake" integer NOT NULL,
  "max_stake" integer NOT NULL,
  "xp_multiplier" real DEFAULT 1 NOT NULL,
  "sort_order" integer NOT NULL
);

CREATE TABLE IF NOT EXISTS "users" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "display_name" varchar(64) NOT NULL,
  "avatar_preset" varchar(32) DEFAULT 'regular' NOT NULL,
  "bankroll" bigint DEFAULT 10000 NOT NULL,
  "xp" integer DEFAULT 0 NOT NULL,
  "xp_level" integer DEFAULT 1 NOT NULL,
  "unlocked_rooms" jsonb DEFAULT '["bronze-floor"]'::jsonb NOT NULL,
  "free_spins_remaining" integer DEFAULT 3 NOT NULL,
  "last_free_spin_reset_day" varchar(10) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "economy_ledger" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "room_tier" varchar(32) NOT NULL,
  "table_id" varchar(64),
  "hand_id" varchar(64),
  "reason" varchar(32) NOT NULL,
  "chip_delta" bigint NOT NULL,
  "xp_delta" integer DEFAULT 0 NOT NULL,
  "bankroll_after" bigint NOT NULL,
  "xp_level_after" integer NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "economy_ledger_user_idx" ON "economy_ledger" ("user_id", "created_at");

CREATE TABLE IF NOT EXISTS "hand_history" (
  "hand_id" varchar(64) PRIMARY KEY NOT NULL,
  "room_code" varchar(32) NOT NULL,
  "room_tier" varchar(32) NOT NULL,
  "table_id" varchar(64) NOT NULL,
  "game_type" varchar(24) NOT NULL,
  "pot_total" bigint NOT NULL,
  "server_seed_hash" varchar(128),
  "server_seed" varchar(128),
  "winners_json" jsonb NOT NULL,
  "settled_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "hand_history_room_idx" ON "hand_history" ("room_code", "settled_at");

INSERT INTO "room_tiers" ("id", "name", "required_level", "min_bankroll", "min_stake", "max_stake", "xp_multiplier", "sort_order")
VALUES
  ('bronze-floor', 'The Bronze Floor', 1, 0, 25, 1000, 1.0, 1),
  ('onyx-lounge', 'The Onyx Lounge', 5, 5000, 250, 10000, 1.5, 2),
  ('apex-penthouse', 'The Apex Penthouse', 15, 50000, 2500, 100000, 2.5, 3)
ON CONFLICT ("id") DO UPDATE SET
  "name" = EXCLUDED."name",
  "required_level" = EXCLUDED."required_level",
  "min_bankroll" = EXCLUDED."min_bankroll",
  "min_stake" = EXCLUDED."min_stake",
  "max_stake" = EXCLUDED."max_stake",
  "xp_multiplier" = EXCLUDED."xp_multiplier",
  "sort_order" = EXCLUDED."sort_order";
