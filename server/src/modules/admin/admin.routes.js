import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.js";
import { getAdminOverview } from "./admin-overview.service.js";
import { analyticsQuery, getAnalytics } from "./analytics.service.js";
import { guard, handle, handleAdminDatabaseError, parse } from "./catalog.routes.js";
import catalogRoutes from "./catalog.routes.js";
import inventoryRoutes from "./inventory.routes.js";
import orderRoutes from "./admin-orders.routes.js";
import batchRoutes from "./admin-batches.routes.js";
import deliveryRouteRoutes from "./admin-delivery-route.routes.js";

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

router.get("/analytics", ...guard, handle(req => getAnalytics(parse(analyticsQuery, req.query))));
router.use("/analytics", handleAdminDatabaseError);
router.use(orderRoutes, batchRoutes, deliveryRouteRoutes, inventoryRoutes, catalogRoutes);

export default router;
