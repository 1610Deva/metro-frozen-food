import prisma from "../../lib/prisma.js";
import { bankInstructions, PaymentError, proofKey, sanitizeProof, storeProof } from "./payment-proof.js";

const select = { id: true, status: true, totalAmount: true, fulfillmentMethod: true,
  payment: { select: { id: true, method: true, status: true, amount: true, proofObjectKey: true, updatedAt: true } } };

export const retryableTransfer = (payment) => payment?.method === "BANK_TRANSFER" && payment.status === "REJECTED";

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
  const retry = retryableTransfer(order.payment);
  const eligible = (!order.payment || retry) && order.status === "PENDING" && Boolean(cash);
  return { payment: publicPayment(order.payment), eligible,
    cash: eligible && !retry ? cash : null, bank: eligible ? bank : null };
}

function check(order, method, key, bank) {
  if (order.payment) {
    if (order.status === "PENDING" && retryableTransfer(order.payment) && method === "BANK_TRANSFER") {
      if (!cashMethod(order.fulfillmentMethod)) throw new PaymentError(409, "Pengiriman tidak mendukung unggah ulang.");
      if (!bank) throw new PaymentError(503, "Transfer bank belum tersedia.");
      if (!key || order.payment.proofObjectKey === key) throw new PaymentError(400, "Unggah bukti transfer yang telah diperbaiki.");
      return null;
    }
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
  const initial = await owned();
  const existing = check(initial, method, key, bank);
  if (existing) return publicPayment(existing);
  if (key) await upload(key, await sanitize(bytes, type));
  try {
    const payment = await db.$transaction(async tx => {
      const order = await paymentOrder(customerId, orderId, tx);
      const replay = check(order, method, key, bank);
      if (replay) return replay;
      if (initial.payment || order.payment) {
        const previous = initial.payment;
        if (!retryableTransfer(previous) || !retryableTransfer(order.payment) ||
            previous.id !== order.payment.id || previous.proofObjectKey !== order.payment.proofObjectKey ||
            previous.updatedAt.getTime() !== order.payment.updatedAt.getTime()) {
          throw new PaymentError(409, "Status pembayaran berubah. Muat ulang pesanan.");
        }
        const updated = await tx.payment.updateMany({ where: {
          id: previous.id, status: "REJECTED", updatedAt: previous.updatedAt, proofObjectKey: previous.proofObjectKey,
        }, data: { status: "AWAITING_VERIFICATION", proofObjectKey: key, verifiedAt: null, verifiedById: null } });
        if (updated.count !== 1) throw new PaymentError(409, "Status pembayaran berubah. Muat ulang pesanan.");
        return { ...order.payment, status: "AWAITING_VERIFICATION" };
      }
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
