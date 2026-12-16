import { Router } from "express";
import { FulfillmentMethod, OrderStatus, PaymentStatus } from "@prisma/client";
import { z } from "zod";
import { readProof, PaymentError } from "../orders/payment-proof.js";
import { guard, handle, handleAdminDatabaseError, parse, requireJson } from "./catalog.routes.js";
import { adminProofKey, applyAdminOrderAction, getAdminOrder, listAdminOrders } from "./admin-orders.service.js";
import { uuid } from "./inventory.validation.js";
import { nextOrderStatus } from "./admin-order-policy.js";
import { CatalogError } from "./catalog.service.js";

const router = Router();
const orderParam = z.strictObject({ id: uuid });
const version = z.string().regex(/^[a-f0-9]{64}$/);
const index = (max) => z.string().regex(/^[0-9]+$/).transform(Number).pipe(z.number().int().min(1).max(max));
const query = z.strictObject({
  page: index(10000).default(1), limit: index(50).default(20),
  search: z.string().trim().max(100).refine((value) => !value.includes("\0")).default(""),
  status: z.enum(OrderStatus).optional(),
  paymentStatus: z.enum([...Object.values(PaymentStatus), "NONE"]).optional(),
  fulfillmentMethod: z.enum(FulfillmentMethod).optional(),
  branchId: uuid.optional(), from: z.iso.date().optional(), to: z.iso.date().optional(),
}).refine(({ from, to }) => !from || !to || from <= to, { path: ["to"], message: "Rentang tanggal tidak valid." });
const requiresReason = ["CANCEL", "REJECT_ORDER", "REJECT_TRANSFER"];
const action = z.strictObject({
  version, action: z.enum([...Object.keys(nextOrderStatus), "APPROVE_TRANSFER", "REJECT_TRANSFER", "CONFIRM_CASH", "RESCHEDULE"]),
  slotStart: z.iso.datetime().optional(),
  reason: z.string().trim().min(5).max(500).refine((value) => !value.includes("\0")).optional(),
}).refine(value => (value.action === "RESCHEDULE") === Boolean(value.slotStart), { path: ["slotStart"], message: "Jadwal tidak sesuai." })
  .refine((value) => requiresReason.includes(value.action) === Boolean(value.reason),
  { path: ["reason"], message: "Alasan wajib untuk tindakan penolakan atau pembatalan." });

router.get("/orders", ...guard, handle((req) => listAdminOrders(parse(query, req.query))));
router.get("/orders/:id", ...guard, handle((req) => getAdminOrder(parse(orderParam, req.params).id)));
router.post("/orders/:id/actions", ...guard, requireJson, handle((req) =>
  applyAdminOrderAction(parse(orderParam, req.params).id, req.user.id, parse(action, req.body))));
router.get("/orders/:id/proof", ...guard, async (req, res, next) => {
  try {
    const id = parse(orderParam, req.params).id;
    const snapshot = parse(z.strictObject({ version }), req.query).version;
    const proof = await readProof(await adminProofKey(id, snapshot));
    return res.set({
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    }).type("image/jpeg").send(proof);
  } catch (error) {
    if (error instanceof CatalogError) return res.status(error.status).json({
      success: false, message: error.message, errors: error.errors,
    });
    if (error instanceof PaymentError) return res.status(error.status).json({ success: false, message: error.message });
    return next(error);
  }
});
router.use("/orders", handleAdminDatabaseError);

export default router;
