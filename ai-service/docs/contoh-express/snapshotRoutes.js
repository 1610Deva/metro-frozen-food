// CONTOH untuk tim Full-stack (belum diuji terhadap database): salin ke server/src/routes/snapshotRoutes.js
// Pasang di app.js:  app.use('/internal', snapshotRoutes)
// Lalu di ai-service: BACKEND_SNAPSHOT_URL=http://localhost:5000/internal/ai-snapshot
import { Router } from "express";
import prisma from "../lib/prisma.js";

const router = Router();

router.get("/ai-snapshot", async (req, res, next) => {
  const key = process.env.INTERNAL_API_KEY;
  if (!key || req.get("x-internal-key") !== key) return res.status(401).json({ detail: "Tidak diizinkan." });
  try {
    const [categories, products, branches, stocks] = await Promise.all([
      prisma.category.findMany(),
      prisma.product.findMany({ where: { isActive: true } }),
      prisma.branch.findMany({ where: { isActive: true } }),
      prisma.branchStock.findMany(),
    ]);
    res.json({
      categories: categories.map((c) => ({ id: c.id, name: c.name })),
      products: products.map((p) => ({
        id: p.id, sku: p.sku, category_id: p.categoryId, name: p.name, description: p.description,
        price: Number(p.price), brand: p.brand, aliases: p.aliases, recipe_type: p.recipeType,
        servings_per_pack: p.servingsPerPack, is_lauk: p.isLauk, carton_qty: p.cartonQty,
        low_stock_threshold: p.lowStockThreshold,
      })),
      branches: branches.map((b) => ({
        id: b.id, code: b.code, name: b.name, address: b.address,
        latitude: Number(b.latitude), longitude: Number(b.longitude),
      })),
      branch_stock: stocks.map((s) => ({ branch_id: s.branchId, product_id: s.productId, stock_quantity: s.stockQuantity })),
    });
  } catch (error) {
    next(error);
  }
});

export default router;
