import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import { demoBatchSlot } from "../../../../data-science/src/batchDelivery.js";
import { advanceBatch, batchCandidates, createBatch, listBatches, quoteBatch } from "./admin-batches.service.js";

import { batchTiming, minimumDate, scheduleOptions, customerSchedule } from "../../config/batch-policy.js";
import { deliveryRoutePool } from "./admin-delivery-route.routes.js";

const zones = { a: ["Rungkut", "Gubeng"], b: ["Rungkut"] };
const createdAt = new Date("2099-01-01T01:00:00Z");
const slot = demoBatchSlot("Rungkut", createdAt, new Date("2099-01-03T00:00:00+07:00"));
const schedule = { deliveryDate: slot.slotStart.slice(0, 10), slot: "15:00" };
const preview = (orderIds, ...args) => quoteBatch({ orderIds, ...schedule }, ...args);
const amount = new Prisma.Decimal("50000.00");

function order(id) {
  return {
    id, orderCode: "QA-" + id, status: "WAITING_FOR_BATCH", fulfillmentMethod: "BATCH_DELIVERY", batchId: null,
    branchId: "a", branch: { name: "Cabang QA", isActive: true }, deliveryZone: "Rungkut",
    createdAt, updatedAt: createdAt, verifiedAt: createdAt, requestedSlotStart: new Date(slot.slotStart),
    requestedSlotEnd: new Date(slot.slotEnd), totalAmount: amount,
    payment: { status: "PAID", method: "BANK_TRANSFER", amount, verifiedAt: createdAt, updatedAt: createdAt },
    items: [{ productId: "p", quantity: 2 }],
    stockMovements: [{ movementType: "SALE", quantityChange: -2, stockBefore: 2, stockAfter: 0,
      branchStock: { branchId: "a", productId: "p" } }],
  };
}

test("WIB midnight, H+2 and review age use creation day even after a refresh", () => {
  const a = { ...order("1"), createdAt: new Date("2026-12-16T16:59:59Z") };
  const b = { ...order("2"), createdAt: new Date("2026-12-16T17:00:00Z") };
  assert.equal(minimumDate([a]), "2026-12-18");
  assert.equal(minimumDate([b, a]), "2026-12-19");
  const due = new Date("2026-12-18T17:00:00Z");
  assert.equal(batchTiming(b, due).review, null);
  assert.equal(batchTiming(a, due).review, "DUE");
  assert.equal(batchTiming(a, new Date("2026-12-19T17:00:00Z")).review, "OVERDUE");
  assert.equal(batchTiming({ ...a, status: "PENDING" }, due).review, null);
  assert.equal(batchTiming({ ...a, payment: { status: "AWAITING_VERIFICATION" } }, due).review, null);
  assert.equal(a.status, "WAITING_FOR_BATCH");
});

test("different provisional windows share a later DS slot without mutating the orders", async () => {
  const second = new Date("2099-01-05T01:00:00Z");
  const proposed = demoBatchSlot("Rungkut", second);
  const orders = [order("1"), { ...order("2"), createdAt: second,
    requestedSlotStart: new Date(proposed.slotStart), requestedSlotEnd: new Date(proposed.slotEnd) }];
  const db = { order: { findMany: () => orders } };
  const { firstDate } = scheduleOptions(orders[1], second);
  const request = { orderIds: ["1", "2"], deliveryDate: firstDate, slot: "15:00" };
  const pool = await batchCandidates(db, zones, second);
  assert.equal(pool.count, 2);
  assert.equal(pool.groups[0].orders[0].review, "OVERDUE");
  const quote = await quoteBatch(request, db, zones, second);
  assert.equal(quote.slotStart, firstDate + "T08:00:00.000Z");
  const later = days => new Date(Date.parse(firstDate) + days * 86400000).toISOString().slice(0, 10);
  const changed = await quoteBatch({ ...request, deliveryDate: later(2) }, db, zones, second);
  assert.notEqual(quote.costBreakdown.version, changed.costBreakdown.version);
  for (const invalid of [{ deliveryDate: "2099-01-06" }, { deliveryDate: later(1) }, { slot: "16:00" }]) {
    await assert.rejects(quoteBatch({ ...request, ...invalid }, db, zones, second), {
      status: 409,
      errors: {
        code: "BATCH_SCHEDULE_UNAVAILABLE",
        fields: { deliveryDate: "Periksa tanggal dan jam keberangkatan." },
      },
    });
  }
  assert.equal(orders[0].requestedSlotStart.toISOString(), slot.slotStart);
});

test("one order waits, larger groups allow a two or three order preview without leaking payment data", async () => {
  const orders = [order("1")];
  const db = { order: { findMany: ({ where }) => orders.filter(o => !where.id || where.id.in.includes(o.id)) } };
  assert.equal((await batchCandidates(db, zones)).count, 0);
  orders.push(order("2"), order("3"), order("4"));
  const pool = await batchCandidates(db, zones);
  assert.equal(pool.count, 4);
  assert.equal(pool.groups[0].orders[0].orderCode, "QA-1");
  assert.equal(pool.groups[0].orders[0].payment, undefined);
  assert.equal((await batchCandidates(db, zones, new Date(slot.slotEnd))).count, 4);
  const pair = await preview(["2", "1"], db, zones);
  assert.equal(pair.estimatedCost, 21000);
  assert.equal(pair.separateEstimatedCost, 30000);
  assert.equal(pair.costBreakdown.perOrder, 10500);
  assert.equal(pair.costBreakdown.savings, 9000);
  const trio = await preview(["1", "2", "3"], db, zones);
  assert.equal(trio.costBreakdown.perOrder, 8000);
  assert.equal(trio.costBreakdown.savings, 21000);
  for (const ids of [["1"], ["1", "1"], ["1", "2", "3", "4"], ["1", "5"]]) {
    await assert.rejects(preview(ids, db, zones), { status: 409 });
  }
});

test("mixed, unpaid, assigned, expired and unallocated selections fail closed", async () => {
  const ids = ["1", "2"];
  for (const changes of [
    { branchId: "b", stockMovements: [{ ...order("2").stockMovements[0], branchStock: { branchId: "b", productId: "p" } }] },
    { deliveryZone: "Gubeng" }, { requestedSlotEnd: null }, { batchId: "existing" }, { status: "PENDING" },
    { fulfillmentMethod: "DIRECT_DELIVERY" }, { verifiedAt: null }, { payment: null },
    { payment: { ...order("2").payment, status: "AWAITING_VERIFICATION" } },
    { payment: { ...order("2").payment, verifiedAt: null } },
    { payment: { ...order("2").payment, amount: new Prisma.Decimal(1) } },
    { stockMovements: [] }, { stockMovements: [{ ...order("2").stockMovements[0], movementType: "CANCELLATION" }] },
  ]) {
    const db = { order: { findMany: () => [order("1"), { ...order("2"), ...changes }] } };
    await assert.rejects(preview(ids, db, zones), { status: 409 });
  }
  const db = { order: { findMany: () => ids.map(order) } };
  await assert.rejects(preview(ids, db, zones, new Date(slot.slotEnd)), { status: 409 });
  await assert.rejects(preview(ids, db, null), { status: 409 });
});

test("creation rechecks the preview, claims both orders once and records explicit handoff and completion", async () => {
  const orderIds = ["1", "2"];
  const orders = orderIds.map(order);
  const history = [];
  let batch;
  const db = {
    $transaction: (work, options) => {
      assert.equal(options.isolationLevel, "Serializable");
      return work(db);
    },
    order: {
      findMany: () => orders,
      updateMany: ({ where, data }) => {
        const matches = orders.filter(o => where.id.in.includes(o.id) && o.status === where.status && o.batchId === where.batchId);
        matches.forEach(o => Object.assign(o, data));
        return { count: matches.length };
      },
    },
    deliveryBatch: {
      findMany: () => [batch],
      findUnique: () => batch,
      findUniqueOrThrow: () => batch,
      create: ({ data }) => {
        assert.equal(batch, undefined);
        batch = { ...data, id: "batch", orders, status: "CREATED",
          slotStart: new Date(data.slotStart), slotEnd: new Date(data.slotEnd) };
        return batch;
      },
      updateMany: ({ where, data }) => {
        assert.equal(where.status, batch.status);
        Object.assign(batch, data);
        return { count: 1 };
      },
    },
    orderStatusHistory: { createMany: ({ data }) => history.push(...data) },
  };
  const { costBreakdown: { version } } = await preview(orderIds, db, zones);
  const create = () => createBatch({ orderIds, version, ...schedule }, "admin", db, zones);
  const later = new Date(Date.parse(slot.slotStart) + 2 * 86400000).toISOString().slice(0, 10);
  orders[1].updatedAt = new Date(createdAt.getTime() + 1);
  await assert.rejects(create(), { status: 409 });
  assert.equal(batch, undefined);
  orders[1].updatedAt = createdAt;
  await assert.rejects(createBatch({ orderIds, version, ...schedule, deliveryDate: later }, "admin", db, zones), { status: 409 });
  await create();
  await create();
  const { batchSchedule } = customerSchedule({ ...orders[0], batch });
  assert.deepEqual(batchSchedule.slotStart, batch.slotStart);
  const route = await deliveryRoutePool({ branch: { findMany: () => [] },
    order: { findMany: ({ select }) => orders.map(o => Object.fromEntries(Object.keys(select).map(k => [k, o[k]]))) } });
  assert.deepEqual(route.orders[0].requestedSlotStart, batch.slotStart);
  assert.deepEqual(route.orders[0].requestedSlotEnd, batch.slotEnd);
  assert.ok(orders.every(o => o.payment.amount.equals(amount) && o.stockMovements[0].quantityChange === -2));
  assert.equal(history.length, 2);
  assert.ok(orders.every(o => o.batchId === "batch" && o.status === "BATCH_ASSIGNED"));
  const advance = (action, now, slotStart) => advanceBatch("batch", { action, slotStart }, "admin", db, zones, now);
  const before = new Date(batch.slotStart.getTime() - 1);
  const expired = new Date(batch.slotEnd);
  assert.equal((await listBatches(1, db, before)).batches[0].action, null);
  await assert.rejects(advance("COMPLETE", before), { status: 409 });
  await assert.rejects(advance("DISPATCH", before), { status: 409 });
  await assert.rejects(advance("RESCHEDULE", before, slot.slotStart), { status: 409 });
  await assert.rejects(advance("DISPATCH", expired), { status: 409 });
  const [detail] = (await listBatches(1, db, expired)).batches;
  assert.equal(detail.action, "RESCHEDULE");
  await assert.rejects(advance("RESCHEDULE", expired, slot.slotStart), { status: 409 });
  assert.equal(history.length, 2);
  await advance("RESCHEDULE", expired, detail.nextSlot.slotStart);
  assert.equal(batch.slotStart.toISOString(), detail.nextSlot.slotStart);
  assert.deepEqual(batch.scheduledAt, batch.slotStart);
  assert.ok(orders.every(o => o.status === "BATCH_ASSIGNED" && o.batchId === batch.id &&
    o.requestedSlotStart.toISOString() === detail.nextSlot.slotStart && o.requestedSlotEnd.toISOString() === detail.nextSlot.slotEnd));
  await assert.rejects(advance("RESCHEDULE", expired, detail.nextSlot.slotStart), { status: 409 });
  assert.equal(history.length, 4);
  assert.equal((await listBatches(1, db, batch.slotStart)).batches[0].action, "DISPATCH");
  await advance("DISPATCH", batch.slotStart);
  await advance("DISPATCH", batch.slotStart);
  assert.equal(history.length, 6);
  await advance("COMPLETE", batch.slotEnd);
  assert.equal(history.length, 8);
  assert.ok(orders.every(o => o.status === "COMPLETED" && o.totalAmount.equals(amount)));
  assert.equal(batch.status, "COMPLETED");
});

test("a lost claim aborts the transaction before any status history is written", async () => {
  const orderIds = ["1", "2"];
  const db = {
    $transaction: work => work(db),
    order: { findMany: () => orderIds.map(order), updateMany: () => ({ count: 1 }) },
    deliveryBatch: { findUnique: () => null, create: () => ({ id: "batch" }) },
    orderStatusHistory: { createMany: () => assert.fail("partial assignment") },
  };
  const { costBreakdown: { version } } = await preview(orderIds, db, zones);
  await assert.rejects(createBatch({ orderIds, version, ...schedule }, "admin", db, zones), { status: 409 });
});

test("overlapping assignments leave only one complete membership and one history per winner", async () => {
  const rows = ["1", "2", "3"].map(order);
  const history = [];
  const db = {
    $transaction: work => work(db),
    order: {
      findMany: ({ where }) => rows.filter(o => where.id.in.includes(o.id)).map(o => ({ ...o })),
      updateMany: ({ where, data }) => {
        assert.equal(where.batchId, null);
        assert.equal(where.status, "WAITING_FOR_BATCH");
        const matched = rows.filter(o => where.id.in.includes(o.id) && o.batchId === where.batchId);
        // Emulate rollback of a partial claim in this isolated fixture.
        if (matched.length === where.id.in.length) matched.forEach(o => Object.assign(o, data));
        return { count: matched.length };
      },
    },
    deliveryBatch: { findUnique: () => null, create: ({ data }) => ({ id: data.batchCode }),
      findUniqueOrThrow: ({ where }) => where },
    orderStatusHistory: { createMany: ({ data }) => history.push(...data) },
  };
  const results = await Promise.allSettled([["1", "2"], ["2", "3"]].map(async orderIds => {
    const { costBreakdown: { version } } = await preview(orderIds, db, zones);
    return createBatch({ orderIds, version, ...schedule }, "qa", db, zones);
  }));
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(results.find(r => r.status === "rejected").reason.status, 409);
  assert.equal(rows.filter(o => o.batchId).length, 2);
  assert.equal(history.length, 2);
  assert.equal(history.filter(h => h.orderId === "2").length, 1);
});
