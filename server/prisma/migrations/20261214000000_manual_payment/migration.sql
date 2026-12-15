-- Review before deployment. Existing orders intentionally receive no payment row.
BEGIN;
CREATE TYPE "PaymentMethod" AS ENUM ('BANK_TRANSFER', 'COD', 'PAY_AT_STORE');
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING_PAYMENT', 'AWAITING_VERIFICATION', 'PAID', 'REJECTED');
CREATE TABLE "payments" (
  "id" UUID PRIMARY KEY,
  "order_id" UUID NOT NULL REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "method" "PaymentMethod" NOT NULL,
  "status" "PaymentStatus" NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL CHECK ("amount" >= 0),
  "proof_object_key" TEXT,
  "verified_by" TEXT REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "verified_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CHECK (("method" = 'BANK_TRANSFER') = ("proof_object_key" IS NOT NULL)),
  CHECK ("status" <> 'AWAITING_VERIFICATION' OR "method" = 'BANK_TRANSFER'),
  CHECK (("verified_at" IS NULL) = ("verified_by" IS NULL)),
  CHECK ("status" <> 'PAID' OR "verified_at" IS NOT NULL)
);
CREATE UNIQUE INDEX "payments_order_id_key" ON "payments"("order_id");
ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE "payments" FROM PUBLIC, anon, authenticated;
COMMIT;
