import { createHash } from "node:crypto";
import { demoBatchSlot, generateBatches } from "../../../../data-science/src/batchDelivery.js";
import { batchTiming, demoZones, operatingSlot, scheduleOptions, rescheduleNote, storedBatchSlot } from "../../config/batch-policy.js";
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

// Validate the persisted proposal before evaluating a new window on a routing-only copy.
function eligible(order, zones) {
  return order.status === waiting.status && order.fulfillmentMethod === waiting.fulfillmentMethod &&
    order.batchId === null && verified(order) && storedBatchSlot(order, zones);
}

function simulate(orders, slot) {
  return generateBatches({ ...slot, orders: orders.map(({ id, branchId, deliveryZone, createdAt,
    fulfillmentMethod, status, batchId }) => ({
    id, branchId, deliveryZone, createdAt, fulfillmentMethod, status, batchId,
    requestedSlotStart: slot.slotStart, requestedSlotEnd: slot.slotEnd,
  })) });
}

export async function batchCandidates(tx = prisma, zones = demoZones(), now = new Date()) {
  if (!zones) return { enabled: false, groups: [], unmatched: [], count: 0, remaining: 0 };
  const orders = await tx.order.findMany({ where: waiting, select: orderSelect,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  const pools = new Map();
  const byId = new Map();
  for (const order of orders) {
    byId.set(order.id, { id: order.id, orderCode: order.orderCode, createdAt: order.createdAt,
      ...batchTiming(order, now) });
    if (!eligible(order, zones)) continue;
    const key = JSON.stringify([order.branchId, order.deliveryZone]);
    if (!pools.has(key)) pools.set(key, []);
    pools.get(key).push(order);
    byId.get(order.id).schedule = scheduleOptions(order, now);
  }
  const groups = [];
  const grouped = new Set();
  const singles = new Set();
  for (const pool of pools.values()) {
    const slot = operatingSlot(pool, now);
    const result = simulate(pool, slot);
    for (const id of result.singleOrderIds) singles.add(id);
    for (const batch of result.batches) {
      groups.push({ ...slot, branch: pool[0].branch.name, orders: batch.orderIds.map(id => byId.get(id)) });
      for (const id of batch.orderIds) grouped.add(id);
    }
  }
  const unmatched = orders.filter(order => !grouped.has(order.id)).map(order => ({
    ...byId.get(order.id), branch: order.branch.name, zoneCode: order.deliveryZone,
    slotStart: order.requestedSlotStart, slotEnd: order.requestedSlotEnd,
    candidateStatus: singles.has(order.id) ? "WAITING" : "REVIEW",
  }));
  return { enabled: true, groups, unmatched, count: grouped.size, remaining: unmatched.length };
}

export async function quoteBatch(selection, tx = prisma, zones = demoZones(), now = new Date()) {
  const { orderIds } = selection;
  if (!zones || orderIds.length < 2 || orderIds.length > 3 || new Set(orderIds).size !== orderIds.length) throw stale();
  const orders = await tx.order.findMany({ where: { ...waiting, id: { in: orderIds } },
    select: orderSelect, orderBy: { id: "asc" } });
  if (orders.length !== orderIds.length || orders.some(o => !eligible(o, zones) ||
      o.branchId !== orders[0].branchId || o.deliveryZone !== orders[0].deliveryZone)) throw stale();
  const slot = operatingSlot(orders, now, selection);
  if (!slot) throw new CatalogError(409, "Jadwal tidak tersedia. Pilih hari operasional mulai H+2 untuk semua pesanan.",
    "BATCH_SCHEDULE_UNAVAILABLE", { deliveryDate: "Periksa tanggal dan jam keberangkatan." });
  const [batch] = simulate(orders, slot).batches;
  if (!batch || batch.orderIds.length !== orderIds.length || batch.branchId !== orders[0].branchId ||
      batch.zoneCode !== orders[0].deliveryZone || batch.slotStart !== slot.slotStart || batch.slotEnd !== slot.slotEnd ||
      orderIds.some(id => !batch.orderIds.includes(id))) throw stale();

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

export function createBatch({ orderIds, version, deliveryDate, slot }, actor, db = prisma, zones = demoZones()) {
  const batchCode = "BT-" + digest([[...orderIds].sort(), version, deliveryDate, slot]).slice(0, 24).toUpperCase();
  return write(db, async tx => {
    const existing = await tx.deliveryBatch.findUnique({ where: { batchCode }, select: batchSelect });
    if (existing) {
      if (existing.costBreakdown?.version !== version || existing.orders.length !== orderIds.length ||
          existing.orders.some(o => !orderIds.includes(o.id))) throw stale();
      return existing;
    }
    const { orderIds: members, ...data } = await quoteBatch({ orderIds, deliveryDate, slot }, tx, zones);
    if (data.costBreakdown.version !== version) throw stale();
    const batch = await tx.deliveryBatch.create({ data: { ...data, batchCode, managedById: actor,
      scheduledAt: data.slotStart }, select: { id: true } });
    const start = new Date(data.slotStart);
    if (start <= new Date()) throw stale();
    await transition(tx, actor, members, batch.id, "WAITING_FOR_BATCH", "BATCH_ASSIGNED",
      { requestedSlotStart: start, requestedSlotEnd: new Date(data.slotEnd) },
      "Jadwal pengiriman dikonfirmasi " + deliveryDate + " pukul " + slot + " WIB.");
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
