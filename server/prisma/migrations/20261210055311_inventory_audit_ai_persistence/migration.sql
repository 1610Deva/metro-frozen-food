BEGIN;

-- CreateEnum
CREATE TYPE "StockMovementType" AS ENUM ('RESTOCK', 'REDUCTION', 'SALE', 'CANCELLATION', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "ChatMessageRole" AS ENUM ('USER', 'ASSISTANT');

-- CreateTable
CREATE TABLE "stock_movements" (
    "id" UUID NOT NULL,
    "branch_stock_id" UUID NOT NULL,
    "order_id" UUID,
    "changed_by" TEXT,
    "movement_type" "StockMovementType" NOT NULL,
    "quantity_change" INTEGER NOT NULL,
    "stock_before" INTEGER NOT NULL,
    "stock_after" INTEGER NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_chat_sessions" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "context" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ai_chat_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_chat_messages" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "role" "ChatMessageRole" NOT NULL,
    "content" TEXT NOT NULL,
    "response_payload" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "stock_movements_branch_stock_id_created_at_idx" ON "stock_movements"("branch_stock_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_movements_order_id_idx" ON "stock_movements"("order_id");

-- CreateIndex
CREATE INDEX "stock_movements_movement_type_created_at_idx" ON "stock_movements"("movement_type", "created_at");

-- CreateIndex
CREATE INDEX "ai_chat_sessions_user_id_updated_at_idx" ON "ai_chat_sessions"("user_id", "updated_at");

-- CreateIndex
CREATE INDEX "ai_chat_messages_session_id_created_at_idx" ON "ai_chat_messages"("session_id", "created_at");

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_branch_stock_id_fkey" FOREIGN KEY ("branch_stock_id") REFERENCES "branch_stock"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_chat_sessions" ADD CONSTRAINT "ai_chat_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_chat_messages" ADD CONSTRAINT "ai_chat_messages_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "ai_chat_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ==========================================
-- STOCK MOVEMENT DATA INTEGRITY
-- ==========================================

ALTER TABLE "stock_movements"
ADD CONSTRAINT "stock_movements_quantity_change_check"
CHECK ("quantity_change" <> 0);

ALTER TABLE "stock_movements"
ADD CONSTRAINT "stock_movements_stock_before_check"
CHECK ("stock_before" >= 0);

ALTER TABLE "stock_movements"
ADD CONSTRAINT "stock_movements_stock_after_check"
CHECK ("stock_after" >= 0);

ALTER TABLE "stock_movements"
ADD CONSTRAINT "stock_movements_balance_check"
CHECK (
    "stock_before"::BIGINT + "quantity_change"::BIGINT
    = "stock_after"
);

-- ==========================================
-- STOCK MOVEMENT TYPE VALIDATION
-- ==========================================

ALTER TABLE "stock_movements"
ADD CONSTRAINT "stock_movements_direction_check"
CHECK (
    (
        "movement_type" IN ('RESTOCK', 'CANCELLATION')
        AND "quantity_change" > 0
    )
    OR
    (
        "movement_type" IN ('REDUCTION', 'SALE')
        AND "quantity_change" < 0
    )
    OR
    (
        "movement_type" = 'ADJUSTMENT'
        AND "quantity_change" <> 0
    )
);

-- ==========================================
-- ORDER REFERENCE VALIDATION
-- ==========================================

ALTER TABLE "stock_movements"
ADD CONSTRAINT "stock_movements_order_reference_check"
CHECK (
    "movement_type" NOT IN ('SALE', 'CANCELLATION')
    OR "order_id" IS NOT NULL
);

-- ==========================================
-- MANUAL STOCK CHANGE VALIDATION
-- ==========================================

ALTER TABLE "stock_movements"
ADD CONSTRAINT "stock_movements_manual_reason_check"
CHECK (
    "movement_type" NOT IN (
        'RESTOCK',
        'REDUCTION',
        'ADJUSTMENT'
    )
    OR (
        "reason" IS NOT NULL
        AND BTRIM("reason") <> ''
    )
);

-- ==========================================
-- PREVENT DUPLICATE ORDER STOCK MOVEMENTS
-- ==========================================

CREATE UNIQUE INDEX "stock_movements_order_event_key"
ON "stock_movements" (
    "order_id",
    "branch_stock_id",
    "movement_type"
)
WHERE "order_id" IS NOT NULL
AND "movement_type" IN ('SALE', 'CANCELLATION');

COMMIT;