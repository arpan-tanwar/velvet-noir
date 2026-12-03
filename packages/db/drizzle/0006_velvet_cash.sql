-- Velvet Cash (N$): the earnable, virtual second currency. Zero real money anywhere:
-- Collector Packs are unlocked with earned Velvet Cash, so all card-payment columns go.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "cash_balance" bigint DEFAULT 25 NOT NULL;
ALTER TABLE "economy_ledger" ADD COLUMN IF NOT EXISTS "cash_delta" integer DEFAULT 0 NOT NULL;
ALTER TABLE "economy_ledger" ADD COLUMN IF NOT EXISTS "cash_after" bigint DEFAULT 0 NOT NULL;
ALTER TABLE "store_purchases" ADD COLUMN IF NOT EXISTS "price_cash" integer DEFAULT 0 NOT NULL;
ALTER TABLE "store_purchases" ALTER COLUMN "mode" SET DEFAULT 'cash';
DROP INDEX IF EXISTS "store_purchases_pi_idx";
ALTER TABLE "store_purchases" DROP COLUMN IF EXISTS "amount_cents";
ALTER TABLE "store_purchases" DROP COLUMN IF EXISTS "payment_intent_id";
ALTER TABLE "store_purchases" DROP COLUMN IF EXISTS "reversal_seq";
