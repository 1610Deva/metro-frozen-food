BEGIN;

CREATE TABLE "payment_decisions" (
    "id" UUID PRIMARY KEY,
    "payment_id" UUID NOT NULL REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "actor_id" TEXT NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "status" "PaymentStatus" NOT NULL CHECK ("status" IN ('PAID', 'REJECTED')),
    "amount" DECIMAL(12,2) NOT NULL CHECK ("amount" >= 0),
    "attempt_hash" VARCHAR(64) NOT NULL CHECK ("attempt_hash" ~ '^[0-9a-f]{64}$'),
    "reason" TEXT,
    "decided_at" TIMESTAMPTZ(3) NOT NULL,
    CHECK ("status" <> 'REJECTED' OR ("reason" IS NOT NULL AND length(btrim("reason")) BETWEEN 5 AND 500))
);
CREATE UNIQUE INDEX "payment_decisions_payment_id_attempt_hash_key" ON "payment_decisions" ("payment_id", "attempt_hash");
CREATE INDEX "payment_decisions_payment_id_decided_at_idx" ON "payment_decisions" ("payment_id", "decided_at");
ALTER TABLE "payment_decisions" ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE "payment_decisions" FROM PUBLIC, anon, authenticated;

COMMIT;
