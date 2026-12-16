BEGIN;

ALTER TABLE "stock_movements"
ADD COLUMN "manual_intent_hash" VARCHAR(67);

ALTER TABLE "stock_movements"
ADD CONSTRAINT "stock_movements_manual_intent_check" CHECK (
  "manual_intent_hash" IS NULL OR (
    "manual_intent_hash" ~ '^v1:[0-9a-f]{64}$'
    AND "movement_type" IN ('RESTOCK', 'REDUCTION', 'ADJUSTMENT')
    AND "order_id" IS NULL
  )
);

COMMIT;
