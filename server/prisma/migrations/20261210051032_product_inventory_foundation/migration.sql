-- AlterTable
ALTER TABLE "users" ADD COLUMN     "phone" VARCHAR(30);

-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "branches" (
    "id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "address" TEXT NOT NULL,
    "latitude" DECIMAL(10,7) NOT NULL,
    "longitude" DECIMAL(10,7) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "updated_by" TEXT,
    "sku" VARCHAR(50) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "price" DECIMAL(12,2) NOT NULL,
    "image_url" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "weight_gram" INTEGER,
    "low_stock_threshold" INTEGER NOT NULL DEFAULT 10,
    "servings_per_pack" INTEGER,
    "is_lauk" BOOLEAN,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "recipe_type" VARCHAR(100),
    "brand" VARCHAR(100),
    "carton_qty" INTEGER,
    "price_posted_at" DATE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "branch_stock" (
    "id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "updated_by" TEXT,
    "stock_quantity" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "branch_stock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "categories_name_key" ON "categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "branches_code_key" ON "branches"("code");

-- CreateIndex
CREATE UNIQUE INDEX "products_sku_key" ON "products"("sku");

-- CreateIndex
CREATE INDEX "products_category_id_is_active_idx" ON "products"("category_id", "is_active");

-- CreateIndex
CREATE INDEX "branch_stock_product_id_idx" ON "branch_stock"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "branch_stock_branch_id_product_id_key" ON "branch_stock"("branch_id", "product_id");

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_stock" ADD CONSTRAINT "branch_stock_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_stock" ADD CONSTRAINT "branch_stock_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branch_stock" ADD CONSTRAINT "branch_stock_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ==========================================
-- PRODUCT DATA INTEGRITY
-- ==========================================

ALTER TABLE "products"
ADD CONSTRAINT "products_price_check"
CHECK ("price" >= 0);

ALTER TABLE "products"
ADD CONSTRAINT "products_low_stock_threshold_check"
CHECK ("low_stock_threshold" >= 0);

ALTER TABLE "products"
ADD CONSTRAINT "products_weight_gram_check"
CHECK ("weight_gram" IS NULL OR "weight_gram" > 0);

ALTER TABLE "products"
ADD CONSTRAINT "products_servings_per_pack_check"
CHECK ("servings_per_pack" IS NULL OR "servings_per_pack" > 0);

ALTER TABLE "products"
ADD CONSTRAINT "products_carton_qty_check"
CHECK ("carton_qty" IS NULL OR "carton_qty" > 0);

-- ==========================================
-- INVENTORY DATA INTEGRITY
-- ==========================================

ALTER TABLE "branch_stock"
ADD CONSTRAINT "branch_stock_quantity_check"
CHECK ("stock_quantity" >= 0);

-- ==========================================
-- BRANCH LOCATION INTEGRITY
-- ==========================================

ALTER TABLE "branches"
ADD CONSTRAINT "branches_latitude_check"
CHECK ("latitude" BETWEEN -90 AND 90);

ALTER TABLE "branches"
ADD CONSTRAINT "branches_longitude_check"
CHECK ("longitude" BETWEEN -180 AND 180);