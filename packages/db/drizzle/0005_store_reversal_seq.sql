-- Reversal cycles per store purchase (dispute opened -> closed "won" -> restored).
-- Keys each clawback / restore so a later dispute on the same purchase is a fresh reversal.
ALTER TABLE "store_purchases" ADD COLUMN IF NOT EXISTS "reversal_seq" integer DEFAULT 0 NOT NULL;
