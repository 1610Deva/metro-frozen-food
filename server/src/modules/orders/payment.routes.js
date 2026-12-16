import express, { Router } from "express";
import { z } from "zod";
import prisma from "../../lib/prisma.js";
import { authenticate, authorize } from "../../middleware/auth.js";
import { availableBank, PaymentError, proofLimit, proofTypes, readProof } from "./payment-proof.js";
import { paymentOptions, paymentOrder, retryableTransfer, submitPayment } from "./payment.service.js";

const router = Router();
const resource = "/:orderId/payment";
const cashInput = z.strictObject({ method: z.enum(["COD", "PAY_AT_STORE"]) });
function privateResponse(req, res, next) {
  res.set({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
  next();
}
function validOrder(req, res, next) {
  if (!z.uuid().safeParse(req.params.orderId).success) throw new PaymentError(400, "ID pesanan tidak valid.");
  req.params.orderId = req.params.orderId.toLowerCase();
  const account = req.get("X-Checkout-Account");
  if (account !== undefined && account !== req.user.id) throw new PaymentError(403, "Akun aktif berubah.");
  next();
}
const customer = [privateResponse, authenticate, authorize("CUSTOMER"), validOrder];
router.get("/unfinished-payment", privateResponse, authenticate, authorize("CUSTOMER"), async (req, res) => {
  if (req.get("X-Checkout-Account") !== req.user.id) throw new PaymentError(403, "Akun aktif berubah.");
  const order = await prisma.order.findFirst({
    where: { customerId: req.user.id, status: "PENDING", payment: null,
      fulfillmentMethod: { in: ["SELF_PICKUP", "DIRECT_DELIVERY"] } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true },
  });
  res.json({ success: true, data: { order } });
});

router.get(resource, ...customer, async (req, res) => {
  const order = await paymentOrder(req.user.id, req.params.orderId);
  const options = paymentOptions(order, null);
  if (options.eligible) options.bank = await availableBank();
  const decision = retryableTransfer(order.payment) ? await prisma.paymentDecision.findFirst({
    where: { paymentId: order.payment.id, status: "REJECTED" },
    orderBy: [{ decidedAt: "desc" }, { id: "desc" }], select: { reason: true },
  }) : null;
  res.json({ success: true, data: { ...options, hasProof: Boolean(order.payment?.proofObjectKey),
    ...(decision && { rejectionReason: decision.reason }) } });
});

router.post(resource, ...customer, async (req, res, next) => {
  const origin = req.get("Origin");
  if ((origin && origin !== (process.env.CLIENT_URL || "http://localhost:5173")) ||
      req.get("X-Checkout-Account") !== req.user.id) throw new PaymentError(403, "Permintaan pembayaran tidak diizinkan.");
  if (!req.is(["application/json", ...proofTypes])) throw new PaymentError(415, "Format pembayaran tidak didukung.");
  if (Object.keys(req.query).length) throw new PaymentError(400, "Parameter pembayaran tidak valid.");
  await paymentOrder(req.user.id, req.params.orderId);
  next();
}, express.raw({ type: proofTypes, limit: proofLimit, inflate: false }), async (req, res) => {
  let input;
  if (req.is("application/json")) {
    const parsed = cashInput.safeParse(req.body);
    if (!parsed.success) throw new PaymentError(400, "Pilih pembayaran tunai yang sesuai atau unggah bukti transfer.");
    input = parsed.data;
  } else {
    input = { method: "BANK_TRANSFER", type: req.is(proofTypes), bytes: req.body };
  }
  const payment = await submitPayment(req.user.id, req.params.orderId, input);
  res.json({ success: true, data: { payment } });
});

router.get(resource + "/proof", privateResponse, authenticate, authorize("CUSTOMER", "ADMIN"), validOrder, async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: req.params.orderId, ...(req.user.role === "CUSTOMER" ? { customerId: req.user.id } : {}) },
    select: { payment: { select: { proofObjectKey: true } } },
  });
  const key = order?.payment?.proofObjectKey;
  if (!key) throw new PaymentError(404, "Bukti tidak ditemukan.");
  res.set("Content-Security-Policy", "default-src 'none'; sandbox");
  res.type("image/jpeg").send(await readProof(key));
});

router.use((error, req, res, next) => {
  if (!(error instanceof PaymentError)) return next(error);
  res.status(error.status).json({ success: false, message: error.message });
});
export default router;
