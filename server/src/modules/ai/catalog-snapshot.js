import { timingSafeEqual } from "node:crypto";
import prisma from "../../lib/prisma.js";

export async function catalogSnapshot(req, res) {
  res.set("Cache-Control", "no-store");
  const key = Buffer.from(process.env.INTERNAL_API_KEY?.trim() || "");
  const supplied = Buffer.from(req.get("x-internal-key") || "");
  if (!key.length || key.length !== supplied.length || !timingSafeEqual(key, supplied)) {
    return res.status(401).json({ success: false, message: "Akses internal diperlukan." });
  }

  // Read the public catalog and inventory at the same point in time.
  const [categories, products, branches, stock] = await prisma.$transaction([
    prisma.category.findMany({ select: { id: true, name: true } }),
    prisma.product.findMany({
      where: { isActive: true }, orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, sku: true, name: true, description: true, brand: true, categoryId: true,
        weightGram: true, price: true, lowStockThreshold: true },
    }),
    prisma.branch.findMany({
      where: { isActive: true }, orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, code: true, name: true, address: true, latitude: true, longitude: true },
    }),
    prisma.branchStock.findMany({
      where: { product: { isActive: true }, branch: { isActive: true } },
      select: { productId: true, branchId: true, stockQuantity: true },
    }),
  ], { isolationLevel: "RepeatableRead" });

  return res.json({
    categories, branches,
    products: products.map(({ categoryId, weightGram, lowStockThreshold, ...product }) => ({
      ...product, category_id: categoryId, weight_gram: weightGram, low_stock_threshold: lowStockThreshold,
    })),
    branch_stock: stock.map(row => ({
      product_id: row.productId, branch_id: row.branchId, stock_quantity: row.stockQuantity,
    })),
  });
}
