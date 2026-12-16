import { createHash } from "node:crypto";
import prisma from "../../lib/prisma.js";
import { CatalogError } from "./catalog.service.js";
import { businessDates } from "./inventory.service.js";
import { maxStock } from "./inventory.validation.js";
import { nextOrderStatus, orderActions, orderReplacement } from "./admin-order-policy.js";
import { rescheduleNote } from "../../config/batch-policy.js";

const payment = {
  id: true, method: true, status: true, amount: true, proofObjectKey: true,
  verifiedAt: true, updatedAt: true, verifiedBy: { select: { name: true } },
};
const summarySelect = {
  id: true, orderCode: true, createdAt: true, status: true, fulfillmentMethod: true,
  totalAmount: true, customer: { select: { name: true } },
  branch: { select: { id: true, name: true, code: true } },
  payment: { select: { method: true, status: true } },
};
const detailSelect = {
  ...summarySelect, branchId: true, batchId: true, updatedAt: true,
  recipientName: true, recipientPhone: true, deliveryAddress: true, deliveryZone: true,
  requestedSlotStart: true, requestedSlotEnd: true,
  subtotal: true, shippingFee: true, payment: { select: payment },
  items: { orderBy: { id: "asc" }, select: {
    id: true, productId: true, productNameSnapshot: true, quantity: true, unitPrice: true, subtotal: true,
  } },
};
const readOptions = { isolationLevel: "RepeatableRead" };
const conflict = (code, message) => new CatalogError(409, message, code);
const stale = () => conflict("ORDER_STATE_CHANGED", "Pesanan atau pembayaran berubah. Muat ulang dan tinjau data terbaru.");

async function ownedByAdminScope(db, id) {
  const order = await db.order.findUnique({ where: { id }, select: detailSelect });
  if (!order) throw new CatalogError(404, "Pesanan tidak ditemukan.", "ORDER_NOT_FOUND");
  return order;
}

function version(order) {
  const p = order.payment;
  return createHash("sha256").update(JSON.stringify([
    order.id, order.updatedAt, order.status, order.batchId,
    p && [p.id, p.updatedAt, p.method, p.status, p.amount.toFixed(2), p.proofObjectKey],
  ])).digest("hex");
}

function attemptHash(p) {
  return createHash("sha256").update(JSON.stringify([
    p.id, p.updatedAt, p.method, p.amount.toFixed(2), p.proofObjectKey,
  ])).digest("hex");
}

export async function listAdminOrders(query, db = prisma) {
  const { page, limit, search, status, paymentStatus, fulfillmentMethod, branchId, from, to } = query;
  const term = search.replace(/[\\%_]/g, "\\$&");
  const where = {
    ...(search && { orderCode: { contains: term, mode: "insensitive" } }),
    ...(status && { status }), ...(fulfillmentMethod && { fulfillmentMethod }),
    ...(branchId && { branchId }), ...((from || to) && { createdAt: businessDates(from, to) }),
    ...(paymentStatus && { payment: { is: paymentStatus === "NONE" ? null : { status: paymentStatus } } }),
  };
  return db.$transaction(async (tx) => {
    const [items, total, pending, waitingTransfer, completed] = await Promise.all([
      tx.order.findMany({ where, select: summarySelect, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit, take: limit }),
      tx.order.count({ where }),
      tx.order.count({ where: { AND: [where, { status: "PENDING" }] } }),
      tx.order.count({ where: { AND: [where, { status: "PENDING", payment: { is: {
        method: "BANK_TRANSFER", status: "AWAITING_VERIFICATION",
      } } }] } }),
      tx.order.count({ where: { AND: [where, { status: "COMPLETED" }] } }),
    ]);
    return { items: items.map((item) => ({ ...item, totalAmount: item.totalAmount.toFixed(2) })),
      summary: { total, pending, waitingTransfer, completed },
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }, readOptions);
}

const allocationConflict = () => conflict("ALLOCATION_UNVERIFIED",
  "Alokasi stok tidak cocok dengan item pesanan. Minta pengelola memeriksa catatan SALE dan CANCELLATION.");

async function restorationPlan(tx, order) {
  const movements = await tx.stockMovement.findMany({
    where: { orderId: order.id, movementType: { in: ["SALE", "CANCELLATION"] } },
    orderBy: { branchStockId: "asc" },
    select: { movementType: true, quantityChange: true, stockBefore: true, stockAfter: true, branchStock: {
      select: { id: true, branchId: true, productId: true, stockQuantity: true, updatedAt: true },
    } },
  });
  if (!hasSaleAllocation(order, movements)) throw allocationConflict();
  const items = new Map(order.items.map((item) => [item.productId, item]));
  return movements.map((movement) => {
    const stock = movement.branchStock;
    const item = items.get(stock.productId);
    if (stock.stockQuantity > maxStock - item.quantity) {
      throw conflict("RESTORATION_OVERFLOW", "Kapasitas saldo stok tidak mencukupi untuk pengembalian ini.");
    }
    return { stock, productId: item.productId, quantity: item.quantity, productName: item.productNameSnapshot };
  });
}

export function hasSaleAllocation(order, movements) {
  const items = new Map(order.items.map(item => [item.productId, item.quantity]));
  if (!items.size || items.size !== order.items.length || movements.length !== items.size) return false;
  return movements.every(({ branchStock, movementType, quantityChange, stockBefore, stockAfter }) => {
    const quantity = items.get(branchStock?.productId);
    if (!quantity || quantity < 0 || branchStock.branchId !== order.branchId) return false;
    items.delete(branchStock.productId);
    return movementType === "SALE" && quantityChange === -quantity && stockAfter >= 0 &&
      stockBefore + quantityChange === stockAfter;
  });
}

export function getAdminOrder(id, db = prisma) {
  return db.$transaction(async (tx) => {
    const order = await ownedByAdminScope(tx, id);
    const rows = await tx.orderStatusHistory.findMany({ where: { orderId: id },
      orderBy: [{ changedAt: "asc" }, { id: "asc" }],
      select: { id: true, previousStatus: true, newStatus: true, changeNote: true,
        changedAt: true, changedBy: { select: { name: true } } },
    });
    const history = rows.map(({ changeNote, previousStatus, ...event }) => ({
      ...event, previousStatus,
      ...((previousStatus && (previousStatus === event.newStatus || ["CANCELLED", "REJECTED"].includes(event.newStatus))) && { reason: changeNote }),
    }));
    const nextSlot = orderReplacement(order);
    let actions = orderActions(order, nextSlot);
    let restoration = [];
    let restorationIssue = null;
    if (actions.includes("CANCEL")) {
      try {
        restoration = (await restorationPlan(tx, order)).map(({ productId, quantity, productName }) => ({ productId, quantity, productName }));
      } catch (error) {
        if (!(error instanceof CatalogError)) throw error;
        actions = actions.filter((action) => !["CANCEL", "REJECT_ORDER"].includes(action));
        restorationIssue = error.message;
      }
    }
    const { payment: p, items, subtotal, shippingFee, totalAmount, ...header } = order;
    const decisions = p ? await tx.paymentDecision.findMany({ where: { paymentId: p.id },
      orderBy: [{ decidedAt: "desc" }, { id: "desc" }], take: 20,
      select: { id: true, status: true, amount: true, reason: true, decidedAt: true, actor: { select: { name: true } } },
    }) : [];
    return { ...header, version: version(order), actions, nextSlot, restoration, restorationIssue, history,
      subtotal: subtotal.toFixed(2), shippingFee: shippingFee.toFixed(2), totalAmount: totalAmount.toFixed(2),
      items: items.map((item) => ({ ...item, unitPrice: item.unitPrice.toFixed(2), subtotal: item.subtotal.toFixed(2) })),
      payment: p && { method: p.method, status: p.status, amount: p.amount.toFixed(2),
        hasProof: Boolean(p.proofObjectKey), verifiedAt: p.verifiedAt, verifiedBy: p.verifiedBy,
        decisions: decisions.map((decision) => ({ ...decision, amount: decision.amount.toFixed(2) })) },
    };
  }, readOptions);
}

export async function adminProofKey(id, expectedVersion, db = prisma) {
  const order = await db.order.findUnique({ where: { id }, select: {
    id: true, status: true, batchId: true, updatedAt: true, payment: { select: payment },
  } });
  if (!order) throw new CatalogError(404, "Pesanan tidak ditemukan.", "ORDER_NOT_FOUND");
  if (version(order) !== expectedVersion) throw stale();
  if (!order.payment?.proofObjectKey) throw new CatalogError(404, "Bukti transfer tidak ditemukan.", "PROOF_NOT_FOUND");
  return order.payment.proofObjectKey;
}

async function restore(tx, order, actor, reason, plan) {
  for (const { stock, quantity } of plan) {
    const after = stock.stockQuantity + quantity;
    const result = await tx.branchStock.updateMany({
      where: { id: stock.id, stockQuantity: stock.stockQuantity, updatedAt: stock.updatedAt },
      data: { stockQuantity: after, updatedById: actor },
    });
    if (result.count !== 1) throw stale();
    await tx.stockMovement.create({ data: {
      orderId: order.id, branchStockId: stock.id, changedById: actor,
      movementType: "CANCELLATION", stockBefore: stock.stockQuantity,
      stockAfter: after, quantityChange: quantity, reason,
    } });
  }
}

export async function applyAdminOrderAction(id, actor, input, db = prisma) {
  try {
    return await db.$transaction(async (tx) => {
      const order = await ownedByAdminScope(tx, id);
      if (version(order) !== input.version) throw stale();
      const now = new Date();
      const nextSlot = orderReplacement(order, now);
      if (!orderActions(order, nextSlot).includes(input.action)) {
        throw conflict("ORDER_ACTION_FORBIDDEN", "Tindakan tidak sesuai dengan status pesanan atau pembayaran.");
      }
      const reschedule = input.action === "RESCHEDULE";
      if (reschedule && input.slotStart !== nextSlot.slotStart) throw stale();
      const changeNote = reschedule ? rescheduleNote(order.requestedSlotStart, nextSlot) : input.reason ?? null;
      const status = reschedule ? order.status : input.action === "CONFIRM" && order.fulfillmentMethod === "BATCH_DELIVERY"
        ? "WAITING_FOR_BATCH" : nextOrderStatus[input.action];
      const releasing = status === "CANCELLED" || status === "REJECTED";
      const plan = releasing ? await restorationPlan(tx, order) : [];
      // Every admin write claims the same order row, including payment-only decisions.
      const claimed = await tx.order.updateMany({
        where: { id, status: order.status, updatedAt: order.updatedAt },
        data: { updatedAt: now, ...(status && { status }),
          ...(reschedule && { requestedSlotStart: new Date(nextSlot.slotStart), requestedSlotEnd: new Date(nextSlot.slotEnd) }),
          ...(input.action === "CONFIRM" && { verifiedAt: now, verifiedById: actor }) },
      });
      if (claimed.count !== 1) throw stale();
      if (!status) {
        const p = order.payment;
        const decision = input.action === "REJECT_TRANSFER" ? "REJECTED" : "PAID";
        const updated = await tx.payment.updateMany({
          where: { id: p.id, status: p.status, updatedAt: p.updatedAt, proofObjectKey: p.proofObjectKey },
          data: { status: decision, verifiedById: actor, verifiedAt: now },
        });
        if (updated.count !== 1) throw stale();
        await tx.paymentDecision.create({ data: { paymentId: p.id, actorId: actor, status: decision,
          amount: p.amount, attemptHash: attemptHash(p), reason: input.reason ?? null, decidedAt: now } });
        return { status: order.status, paymentStatus: decision };
      }
      if (releasing) await restore(tx, order, actor, input.reason, plan);
      await tx.orderStatusHistory.create({ data: { orderId: id, changedById: actor,
        previousStatus: order.status, newStatus: status, changedAt: now, changeNote } });
      return { status, paymentStatus: order.payment?.status ?? null };
    }, { isolationLevel: "Serializable", timeout: 15000 });
  } catch (error) {
    if (["P2002", "P2034"].includes(error.code)) throw stale();
    if (error.code === "P2028") throw new CatalogError(503, "Periksa keadaan pesanan sebelum mengirim ulang.", "WRITE_OUTCOME_UNCERTAIN");
    throw error;
  }
}
