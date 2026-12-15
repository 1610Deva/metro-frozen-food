import { Router } from "express";
import { z } from "zod";
import { authenticate, authorize } from "../../middleware/auth.js";
import { createOrder, findOwnedOrder, findOwnedOrderById, OrderError } from "./order.service.js";
import { checkoutKeySchema, parseOrderInput } from "./order.validation.js";
import { historyQuery, listOwnedOrders, ownedStatusHistory } from "./order-history.js";

const router = Router();
const orderIdSchema = z.uuid().transform((value) => value.toLowerCase());

export function orderWriteOrigin(req, res, next) {
  const origin = req.get("Origin");
  const allowed = process.env.CLIENT_URL || "http://localhost:5173";
  if (origin !== undefined && origin !== allowed) {
    return res.status(403).json({ success: false, message: "Asal permintaan tidak diizinkan." });
  }
  if (!req.is("application/json")) {
    return res.status(415).json({ success: false, message: "Gunakan Content-Type application/json." });
  }
  next();
}

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
}, authenticate, authorize("CUSTOMER"), (req, res, next) => {
  // Optional browser precondition only. Authorization always comes from the cookie session.
  const expected = req.get("X-Checkout-Account");
  if (expected !== undefined && expected !== req.user.id) {
    return res.status(403).json({
      success: false, message: "Akun aktif berubah. Masuk kembali untuk memeriksa pesanan.",
      errors: { code: "CHECKOUT_ACCOUNT_CHANGED" },
    });
  }
  next();
});

router.post("/", orderWriteOrigin, async (req, res) => {
  const request = parseOrderInput(req.body);
  if (request.fields) {
    return res.status(400).json({ success: false, message: "Periksa data pesanan.", errors: { fields: request.fields } });
  }
  try {
    const data = await createOrder(req.user.id, request);
    return res.status(data.replayed ? 200 : 201).json({ success: true, data });
  } catch (error) {
    if (!(error instanceof OrderError)) throw error;
    return res.status(error.status).json({ success: false, message: error.message, errors: error.details });
  }
});

router.get("/", async (req, res) => {
  const query = historyQuery.safeParse(req.query);
  if (!query.success) return res.status(400).json({ success: false, message: "Filter pesanan tidak valid." });
  return res.json({ success: true, data: await listOwnedOrders(req.user.id, query.data) });
});

router.get("/by-checkout-key/:checkoutKey", async (req, res) => {
  const key = checkoutKeySchema.safeParse(req.params.checkoutKey);
  if (!key.success) return res.status(400).json({ success: false, message: "Kunci checkout tidak valid." });
  const order = await findOwnedOrder(req.user.id, key.data);
  if (!order) return res.status(404).json({ success: false, message: "Pesanan dengan kunci ini belum ditemukan." });
  return res.json({ success: true, data: { order } });
});

router.get("/:orderId/history", async (req, res) => {
  const orderId = orderIdSchema.safeParse(req.params.orderId);
  if (!orderId.success) return res.status(400).json({ success: false, message: "ID pesanan tidak valid." });
  const history = await ownedStatusHistory(req.user.id, orderId.data);
  if (!history) return res.status(404).json({ success: false, message: "Pesanan tidak ditemukan." });
  return res.json({ success: true, data: { history } });
});

router.get("/:orderId", async (req, res) => {
  const orderId = orderIdSchema.safeParse(req.params.orderId);
  if (!orderId.success) return res.status(400).json({ success: false, message: "ID pesanan tidak valid." });
  const order = await findOwnedOrderById(req.user.id, orderId.data);
  if (!order) return res.status(404).json({ success: false, message: "Pesanan tidak ditemukan." });
  return res.json({ success: true, data: { order } });
});

export default router;
