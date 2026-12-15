import prisma from "../../lib/prisma.js";
import { bankInstructions, PaymentError, proofKey, sanitizeProof, storeProof } from "./payment-proof.js";

const select = { id: true, status: true, totalAmount: true, fulfillmentMethod: true,
  payment: { select: { method: true, status: true, amount: true, proofObjectKey: true } } };

export function cashMethod(method) {
  if (method === "SELF_PICKUP") return "PAY_AT_STORE";
  if (method === "DIRECT_DELIVERY") return "COD";
  return null;
}

export async function paymentOrder(customerId, orderId, db = prisma) {
  const order = await db.order.findUnique({ where: { id: orderId, customerId }, select });
  if (!order) throw new PaymentError(404, "Pesanan tidak ditemukan.");
  return order;
}

export function publicPayment(payment) {
  if (!payment) return null;
  return { method: payment.method, status: payment.status, amount: payment.amount.toFixed(2) };
}

export function paymentOptions(order, bank = bankInstructions()) {
  const cash = cashMethod(order.fulfillmentMethod);
  const eligible = !order.payment && order.status === "PENDING" && Boolean(cash);
  return { payment: publicPayment(order.payment), eligible,
    cash: eligible ? cash : null, bank: eligible ? bank : null };
}

function check(order, method, key, bank) {
  if (order.payment) {
    if (order.payment.method === method && order.payment.proofObjectKey === key) return order.payment;
    throw new PaymentError(409, "Metode pembayaran telah tersimpan. Periksa status pembayaran.");
  }
  const options = paymentOptions(order, bank);
  if (!options.eligible) throw new PaymentError(409, "Status atau pengiriman pesanan ini tidak mendukung pengaturan pembayaran.");
  if (method === "BANK_TRANSFER") {
    if (!bank) throw new PaymentError(503, "Transfer bank belum tersedia.");
    if (!key) throw new PaymentError(400, "Bukti transfer wajib diunggah.");
  } else if (method !== options.cash || key) {
    throw new PaymentError(400, "Metode pembayaran tidak sesuai dengan pesanan.");
  }
  return null;
}

export async function submitPayment(customerId, orderId, { method, bytes, type }, {
  db = prisma, bank = bankInstructions(), sanitize = sanitizeProof, upload = storeProof,
} = {}) {
  const key = bytes?.length ? proofKey(orderId, bytes) : null;
  const owned = () => paymentOrder(customerId, orderId, db);
  const existing = check(await owned(), method, key, bank);
  if (existing) return publicPayment(existing);
  if (key) await upload(key, await sanitize(bytes, type));
  try {
    const payment = await db.$transaction(async tx => {
      const order = await paymentOrder(customerId, orderId, tx);
      const replay = check(order, method, key, bank);
      if (replay) return replay;
      return tx.payment.create({ data: { orderId, method, amount: order.totalAmount,
        status: key ? "AWAITING_VERIFICATION" : "PENDING_PAYMENT", proofObjectKey: key } });
    }, { isolationLevel: "Serializable" });
    return publicPayment(payment);
  } catch (error) {
    if (!["P2002", "P2034"].includes(error.code)) throw error;
    const winner = check(await owned(), method, key, bank);
    if (winner) return publicPayment(winner);
    throw new PaymentError(503, "Status pembayaran perlu diperiksa kembali.");
  }
}
