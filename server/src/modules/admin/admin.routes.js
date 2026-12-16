import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.js";
import { getAdminOverview } from "./admin-overview.service.js";
import catalogRoutes from "./catalog.routes.js";
import inventoryRoutes from "./inventory.routes.js";
import orderRoutes from "./admin-orders.routes.js";
import batchRoutes from "./admin-batches.routes.js";

const router = Router();

function noStore(req, res, next) {
  res.set("Cache-Control", "no-store");
  next();
}

router.get("/overview", noStore, authenticate, authorize("ADMIN"), async (req, res) => {
  const expectedAccount = req.get("X-Checkout-Account");
  if (expectedAccount !== undefined && expectedAccount !== req.user.id) {
    return res.status(403).json({ success: false, message: "Akun aktif berubah. Silakan masuk kembali." });
  }
  return res.json({ success: true, data: await getAdminOverview() });
});

router.use(orderRoutes, batchRoutes, inventoryRoutes, catalogRoutes);

export default router;
