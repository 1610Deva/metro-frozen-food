BEGIN;

-- CreateEnum
CREATE TYPE "FulfillmentMethod" AS ENUM ('SELF_PICKUP', 'DIRECT_DELIVERY', 'BATCH_DELIVERY');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING', 'CONFIRMED', 'PROCESSING', 'READY_FOR_PICKUP', 'WAITING_FOR_BATCH', 'BATCH_ASSIGNED', 'OUT_FOR_DELIVERY', 'COMPLETED', 'CANCELLED', 'REJECTED');

-- CreateEnum
CREATE TYPE "BatchStatus" AS ENUM ('CREATED', 'PROCESSING', 'OUT_FOR_DELIVERY', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "customer_id" TEXT NOT NULL,
    "branch_id" UUID NOT NULL,
    "batch_id" UUID,
    "verified_by" TEXT,
    "order_code" VARCHAR(30) NOT NULL,
    "checkout_key" UUID NOT NULL,
    "fulfillment_method" "FulfillmentMethod" NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING',
    "recipient_name" VARCHAR(150) NOT NULL,
    "recipient_phone" VARCHAR(30) NOT NULL,
    "delivery_address" TEXT,
    "delivery_latitude" DECIMAL(10,7),
    "delivery_longitude" DECIMAL(10,7),
    "delivery_zone" VARCHAR(80),
    "requested_slot_start" TIMESTAMPTZ(3),
    "requested_slot_end" TIMESTAMPTZ(3),
    "subtotal" DECIMAL(12,2) NOT NULL,
    "shipping_fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(12,2) NOT NULL,
    "verified_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "product_name_snapshot" VARCHAR(150) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "subtotal" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_batches" (
    "id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "managed_by" TEXT,
    "batch_code" VARCHAR(30) NOT NULL,
    "zone_code" VARCHAR(80) NOT NULL,
    "scheduled_at" TIMESTAMPTZ(3),
    "slot_start" TIMESTAMPTZ(3) NOT NULL,
    "slot_end" TIMESTAMPTZ(3) NOT NULL,
    "status" "BatchStatus" NOT NULL DEFAULT 'CREATED',
    "estimated_cost" DECIMAL(12,2),
    "separate_estimated_cost" DECIMAL(12,2),
    "cost_breakdown" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "delivery_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_status_history" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "changed_by" TEXT,
    "previous_status" "OrderStatus",
    "new_status" "OrderStatus" NOT NULL,
    "change_note" TEXT,
    "changed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "orders_order_code_key" ON "orders"("order_code");

-- CreateIndex
CREATE INDEX "orders_customer_id_created_at_idx" ON "orders"("customer_id", "created_at");

-- CreateIndex
CREATE INDEX "orders_branch_id_status_created_at_idx" ON "orders"("branch_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "orders_batch_id_idx" ON "orders"("batch_id");

-- CreateIndex
CREATE INDEX "orders_fulfillment_method_status_delivery_zone_requested_sl_idx" ON "orders"("fulfillment_method", "status", "delivery_zone", "requested_slot_start");

-- CreateIndex
CREATE UNIQUE INDEX "orders_customer_id_checkout_key_key" ON "orders"("customer_id", "checkout_key");

-- CreateIndex
CREATE INDEX "order_items_product_id_idx" ON "order_items"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "order_items_order_id_product_id_key" ON "order_items"("order_id", "product_id");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_batches_batch_code_key" ON "delivery_batches"("batch_code");

-- CreateIndex
CREATE INDEX "delivery_batches_branch_id_status_slot_start_idx" ON "delivery_batches"("branch_id", "status", "slot_start");

-- CreateIndex
CREATE INDEX "order_status_history_order_id_changed_at_idx" ON "order_status_history"("order_id", "changed_at");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "delivery_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_verified_by_fkey" FOREIGN KEY ("verified_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_batches" ADD CONSTRAINT "delivery_batches_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_batches" ADD CONSTRAINT "delivery_batches_managed_by_fkey" FOREIGN KEY ("managed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ==========================================
-- ORDER DATA INTEGRITY
-- ==========================================

ALTER TABLE "orders"
ADD CONSTRAINT "orders_subtotal_check"
CHECK ("subtotal" >= 0);

ALTER TABLE "orders"
ADD CONSTRAINT "orders_shipping_fee_check"
CHECK ("shipping_fee" >= 0);

ALTER TABLE "orders"
ADD CONSTRAINT "orders_total_amount_check"
CHECK ("total_amount" = "subtotal" + "shipping_fee");

-- Self-pickup must not have a shipping fee
ALTER TABLE "orders"
ADD CONSTRAINT "orders_pickup_shipping_fee_check"
CHECK (
    "fulfillment_method" <> 'SELF_PICKUP'
    OR "shipping_fee" = 0
);

-- Only batch delivery orders can belong to a batch
ALTER TABLE "orders"
ADD CONSTRAINT "orders_batch_assignment_check"
CHECK (
    "batch_id" IS NULL
    OR "fulfillment_method" = 'BATCH_DELIVERY'
);

-- ==========================================
-- DELIVERY LOCATION & SCHEDULE INTEGRITY
-- ==========================================

ALTER TABLE "orders"
ADD CONSTRAINT "orders_delivery_latitude_check"
CHECK (
    "delivery_latitude" IS NULL
    OR "delivery_latitude" BETWEEN -90 AND 90
);

ALTER TABLE "orders"
ADD CONSTRAINT "orders_delivery_longitude_check"
CHECK (
    "delivery_longitude" IS NULL
    OR "delivery_longitude" BETWEEN -180 AND 180
);

ALTER TABLE "orders"
ADD CONSTRAINT "orders_delivery_coordinates_pair_check"
CHECK (
    ("delivery_latitude" IS NULL AND "delivery_longitude" IS NULL)
    OR
    ("delivery_latitude" IS NOT NULL AND "delivery_longitude" IS NOT NULL)
);

ALTER TABLE "orders"
ADD CONSTRAINT "orders_requested_slot_check"
CHECK (
    (
        "requested_slot_start" IS NULL
        AND "requested_slot_end" IS NULL
    )
    OR
    (
        "requested_slot_start" IS NOT NULL
        AND "requested_slot_end" IS NOT NULL
        AND "requested_slot_end" > "requested_slot_start"
    )
);

-- ==========================================
-- ORDER ITEM DATA INTEGRITY
-- ==========================================

ALTER TABLE "order_items"
ADD CONSTRAINT "order_items_quantity_check"
CHECK ("quantity" > 0);

ALTER TABLE "order_items"
ADD CONSTRAINT "order_items_unit_price_check"
CHECK ("unit_price" >= 0);

ALTER TABLE "order_items"
ADD CONSTRAINT "order_items_subtotal_check"
CHECK ("subtotal" = "unit_price" * "quantity");

-- ==========================================
-- DELIVERY BATCH DATA INTEGRITY
-- ==========================================

ALTER TABLE "delivery_batches"
ADD CONSTRAINT "delivery_batches_slot_check"
CHECK ("slot_end" > "slot_start");

ALTER TABLE "delivery_batches"
ADD CONSTRAINT "delivery_batches_estimated_cost_check"
CHECK (
    "estimated_cost" IS NULL
    OR "estimated_cost" >= 0
);

ALTER TABLE "delivery_batches"
ADD CONSTRAINT "delivery_batches_separate_cost_check"
CHECK (
    "separate_estimated_cost" IS NULL
    OR "separate_estimated_cost" >= 0
);

COMMIT;