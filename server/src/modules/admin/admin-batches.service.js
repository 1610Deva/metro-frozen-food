import { createHash } from "node:crypto";
import { demoBatchSlot, generateBatches } from "../../../../data-science/src/batchDelivery.js";
import { activeBatchSlot, demoZones, replacementSlot, rescheduleNote, storedBatchSlot } from "../../config/batch-policy.js";
import prisma from "../../lib/prisma.js";
import { CatalogError } from "./catalog.service.js";
import { hasSaleAllocation } from "./admin-orders.service.js";

const waiting = { fulfillmentMethod: "BATCH_DELIVERY", status: "WAITING_FOR_BATCH", batchId: null };
const orderSelect = {
  id: true, orderCode: true, status: true, fulfillmentMethod: true, batchId: true,
  createdAt: true, updatedAt: true, verifiedAt: true, branchId: true, deliveryZone: true,
  requestedSlotStart: true, requestedSlotEnd: true, totalAmount: true,
  branch: { select: { name: true, isActive: true } },
  payment: { select: { method: true, status: true, amount: true, updatedAt: true, verifiedAt: true } },
  items: { select: { productId: true, quantity: true } },
  stockMovements: {
    where: { movementType: { in: ["SALE", "CANCELLATION"] } },
    select: { movementType: true, quantityChange: true, stockBefore: true, stockAfter: true,
      branchStock: { select: { branchId: true, productId: true } } },
  },
};
const batchSelect = {
  id: true, batchCode: true, status: true, zoneCode: true, slotStart: true, slotEnd: true,
  branch: { select: { name: true } }, estimatedCost: true, separateEstimatedCost: true, costBreakdown: true,
  orders: { select: { id: true, orderCode: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
};
const stale = () => new CatalogError(409, "Data batch berubah atau tidak memenuhi syarat. Muat ulang dan tinjau kembali.", "BATCH_CHANGED");
const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");

function verified(order) {
  const p = order.payment;
  return order.branch.isActive && order.verifiedAt && p?.method === "BANK_TRANSFER" &&
    p.status === "PAID" && p.verifiedAt && p.amount.equals(order.totalAmount) &&
    hasSaleAllocation(order, order.stockMovements);
}

// Only send routing fields to DS. Group the full waiting pool before the admin picks a subset.
function proposals(orders, zones, now) {
  const slots = new Map();
  for (const order of orders) {
    const slot = activeBatchSlot(order, zones, now);
    if (!slot || !verified(order)) continue;
    if (!slots.has(slot.slotStart)) slots.set(slot.slotStart, { ...slot, orders: [] });
    const { id, branchId, deliveryZone, createdAt, requestedSlotStart, requestedSlotEnd, fulfillmentMethod, status, batchId } = order;
    slots.get(slot.slotStart).orders.push({ id, branchId, deliveryZone, createdAt, requestedSlotStart, requestedSlotEnd,
      fulfillmentMethod, status, batchId });
  }
  const results = [...slots.values()].map(slot => generateBatches(slot));
  return {
    batches: results.flatMap(result => result.batches),
    singleOrderIds: new Set(results.flatMap(result => result.singleOrderIds)),
  };
}

export async function batchCandidates(tx = prisma, zones = demoZones(), now = new Date()) {
  if (!zones) return { enabled: false, groups: [], unmatched: [], count: 0, remaining: 0 };
  const orders = await tx.order.findMany({ where: waiting, select: orderSelect,
    orderBy: [{ requestedSlotStart: "asc" }, { createdAt: "asc" }, { id: "asc" }] });
  const byId = new Map(orders.map(order => [order.id, order]));
  const { batches, singleOrderIds } = proposals(orders, zones, now);
  const groups = batches.map(({ zoneCode, slotStart, slotEnd, orderIds }) => ({
    zoneCode, slotStart, slotEnd, branch: byId.get(orderIds[0]).branch.name,
    orders: orderIds.map(id => ({ id, orderCode: byId.get(id).orderCode })),
  }));
  const grouped = new Set(batches.flatMap(batch => batch.orderIds));
  const unmatched = orders.filter(order => !grouped.has(order.id)).map(order => {
    const nextSlot = replacementSlot(order, zones, now);
    return {
      id: order.id, orderCode: order.orderCode, branch: order.branch.name, zoneCode: order.deliveryZone,
      slotStart: order.requestedSlotStart, slotEnd: order.requestedSlotEnd,
      candidateStatus: nextSlot ? "EXPIRED" : singleOrderIds.has(order.id) ? "WAITING" : "REVIEW",
    };
  });
  return { enabled: true, groups, unmatched, count: grouped.size, remaining: unmatched.length };
}

export async function quoteBatch(orderIds, tx = prisma, zones = demoZones(), now = new Date()) {
  if (!zones || orderIds.length < 2 || orderIds.length > 3 || new Set(orderIds).size !== orderIds.length) throw stale();
  const orders = await tx.order.findMany({ where: { ...waiting, id: { in: orderIds } },
    select: orderSelect, orderBy: { id: "asc" } });
  const [batch] = proposals(orders, zones, now).batches;
  if (!batch || orders.length !== orderIds.length || batch.orderIds.length !== orderIds.length ||
      orders.some(o => !batch.orderIds.includes(o.id) || o.branchId !== batch.branchId || o.deliveryZone !== batch.zoneCode ||
        o.requestedSlotStart.toISOString() !== batch.slotStart || o.requestedSlotEnd.toISOString() !== batch.slotEnd)) throw stale();

  // The two demo sizes both divide into whole rupiah. No customer amounts are changed.
  const perOrder = batch.estimatedCost / orderIds.length;
  if (!batch.costBreakdown?.isSimulation || batch.costBreakdown.stopCount !== orderIds.length ||
      !Number.isSafeInteger(perOrder) || perOrder < 0 || !Number.isSafeInteger(batch.separateEstimatedCost) ||
      batch.separateEstimatedCost < 0 || batch.costBreakdown.savings !== batch.separateEstimatedCost - batch.estimatedCost) throw stale();
  const version = digest([batch, orders.map(o => [o.id, o.updatedAt, o.payment.updatedAt])]);
  return { ...batch, costBreakdown: { ...batch.costBreakdown, perOrder, version } };
}

function batchAction(batch, now) {
  if (batch.status === "OUT_FOR_DELIVERY") return { action: "COMPLETE" };
  if (batch.status !== "CREATED" || now < batch.slotStart) return { action: null };
  if (now < batch.slotEnd) return { action: "DISPATCH" };
  const nextSlot = demoBatchSlot(batch.zoneCode, batch.slotStart, now);
  return { action: nextSlot ? "RESCHEDULE" : null, nextSlot };
}

export async function listBatches(page, db = prisma, now = new Date()) {
  const rows = await db.deliveryBatch.findMany({ select: batchSelect,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 11, skip: (page - 1) * 10 });
  const batches = rows.slice(0, 10).map(batch => ({ ...batch, ...batchAction(batch, now) }));
  return { batches, hasMore: rows.length > 10 };
}

async function write(db, work) {
  try {
    return await db.$transaction(work, { isolationLevel: "Serializable" });
  } catch (error) {
    if (["P2002", "P2034"].includes(error.code)) throw stale();
    throw error;
  }
}

async function transition(tx, actor, orderIds, batchId, previousStatus, newStatus, schedule, changeNote) {
  const assigning = previousStatus === "WAITING_FOR_BATCH";
  const result = await tx.order.updateMany({
    where: { id: { in: orderIds }, fulfillmentMethod: "BATCH_DELIVERY", status: previousStatus,
      batchId: assigning ? null : batchId },
    data: { batchId, status: newStatus, ...schedule },
  });
  if (result.count !== orderIds.length) throw stale();
  await tx.orderStatusHistory.createMany({ data: orderIds.map(orderId => ({
    orderId, previousStatus, newStatus, changedById: actor, changeNote: changeNote ?? null,
  })) });
}

export function createBatch({ orderIds, version }, actor, db = prisma, zones = demoZones()) {
  const batchCode = "BT-" + digest([[...orderIds].sort(), version]).slice(0, 24).toUpperCase();
  return write(db, async tx => {
    const existing = await tx.deliveryBatch.findUnique({ where: { batchCode }, select: batchSelect });
    if (existing) {
      if (existing.costBreakdown?.version !== version || existing.orders.length !== orderIds.length ||
          existing.orders.some(o => !orderIds.includes(o.id))) throw stale();
      return existing;
    }
    const { orderIds: members, ...data } = await quoteBatch(orderIds, tx, zones);
    if (data.costBreakdown.version !== version) throw stale();
    const batch = await tx.deliveryBatch.create({ data: { ...data, batchCode, managedById: actor,
      scheduledAt: data.slotStart }, select: { id: true } });
    await transition(tx, actor, members, batch.id, "WAITING_FOR_BATCH", "BATCH_ASSIGNED");
    return tx.deliveryBatch.findUniqueOrThrow({ where: { id: batch.id }, select: batchSelect });
  });
}

export function advanceBatch(id, input, actor, db = prisma, zones = demoZones(), now) {
  const { action, slotStart } = input;
  return write(db, async tx => {
    const batch = await tx.deliveryBatch.findUnique({ where: { id }, include: { orders: { select: orderSelect } } });
    if (!batch) throw new CatalogError(404, "Batch tidak ditemukan.", "BATCH_NOT_FOUND");
    if (!zones || !batch.costBreakdown?.isSimulation || !batch.costBreakdown.version ||
        batch.orders.length < 2 || batch.orders.length > 3 || batch.orders.length !== batch.costBreakdown.stopCount) throw stale();
    if ((action === "DISPATCH" && batch.status === "OUT_FOR_DELIVERY") ||
        (action === "COMPLETE" && batch.status === "COMPLETED")) return { status: batch.status };
    const allowed = batchAction(batch, now ?? new Date());
    if (!allowed.action || action !== allowed.action || (action === "RESCHEDULE" &&
        (!allowed.nextSlot || slotStart !== allowed.nextSlot.slotStart))) throw stale();
    if (batch.orders.some(o => !verified(o) || (action !== "COMPLETE" && !storedBatchSlot(o, zones)) ||
        o.branchId !== batch.branchId ||
        o.deliveryZone !== batch.zoneCode || o.requestedSlotStart?.getTime() !== batch.slotStart.getTime() ||
        o.requestedSlotEnd?.getTime() !== batch.slotEnd.getTime())) throw stale();
    const ids = batch.orders.map(o => o.id);
    const where = { id, status: batch.status, slotStart: batch.slotStart };
    if (action === "RESCHEDULE") {
      const start = new Date(allowed.nextSlot.slotStart);
      const end = new Date(allowed.nextSlot.slotEnd);
      const note = rescheduleNote(batch.slotStart, allowed.nextSlot);
      const result = await tx.deliveryBatch.updateMany({ where, data: { scheduledAt: start, slotStart: start, slotEnd: end } });
      if (result.count !== 1) throw stale();
      await transition(tx, actor, ids, id, "BATCH_ASSIGNED", "BATCH_ASSIGNED",
        { requestedSlotStart: start, requestedSlotEnd: end }, note);
      return { status: "CREATED" };
    }
    const dispatch = action === "DISPATCH";
    const status = dispatch ? "OUT_FOR_DELIVERY" : "COMPLETED";
    const result = await tx.deliveryBatch.updateMany({ where, data: { status } });
    if (result.count !== 1) throw stale();
    await transition(tx, actor, ids, id, dispatch ? "BATCH_ASSIGNED" : "OUT_FOR_DELIVERY", status);
    return { status };
  });
}
