-- Wave 7: Durable transactional store fulfillment & refund tracking.
CREATE TABLE IF NOT EXISTS "store_purchases" (
  "external_key" varchar(160) PRIMARY KEY NOT NULL,
  "player_id" varchar(64) NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "bundle_id" varchar(32) NOT NULL,
  "mode" varchar(16) NOT NULL,
  "amount_cents" integer DEFAULT 0 NOT NULL,
  "chips_granted" bigint DEFAULT 0 NOT NULL,
  "vip_tier_grant" varchar(16) DEFAULT 'bronze' NOT NULL,
  "cosmetic_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "status" varchar(16) DEFAULT 'granted' NOT NULL,
  "payment_intent_id" varchar(128),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "store_purchases_player_idx" ON "store_purchases" ("player_id", "created_at");
CREATE INDEX IF NOT EXISTS "store_purchases_pi_idx" ON "store_purchases" ("payment_intent_id");
