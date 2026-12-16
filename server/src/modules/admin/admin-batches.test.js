import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import { demoBatchSlot } from "../../../../data-science/src/batchDelivery.js";
import { advanceBatch, batchCandidates, createBatch, listBatches, quoteBatch } from "./admin-batches.service.js";

const zones = { a: ["Rungkut", "Gubeng"], b: ["Rungkut"] };
const createdAt = new Date("2099-01-01T01:00:00Z");
const slot = demoBatchSlot("Rungkut", createdAt);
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

test("one order waits, larger groups allow a two or three order preview without leaking payment data", async () => {
  const orders = [order("1")];
  const db = { order: { findMany: ({ where }) => orders.filter(o => !where.id || where.id.in.includes(o.id)) } };
  assert.equal((await batchCandidates(db, zones)).count, 0);
  orders.push(order("2"), order("3"), order("4"));
  const pool = await batchCandidates(db, zones);
  assert.equal(pool.count, 4);
  assert.deepEqual(pool.groups[0].orders[0], { id: "1", orderCode: "QA-1" });
  assert.equal((await batchCandidates(db, zones, new Date(slot.slotEnd))).count, 0);
  const pair = await quoteBatch(["2", "1"], db, zones);
  assert.equal(pair.estimatedCost, 21000);
  assert.equal(pair.separateEstimatedCost, 30000);
  assert.equal(pair.costBreakdown.perOrder, 10500);
  assert.equal(pair.costBreakdown.savings, 9000);
  const trio = await quoteBatch(["1", "2", "3"], db, zones);
  assert.equal(trio.costBreakdown.perOrder, 8000);
  assert.equal(trio.costBreakdown.savings, 21000);
  for (const ids of [["1"], ["1", "1"], ["1", "2", "3", "4"], ["1", "5"]]) {
    await assert.rejects(quoteBatch(ids, db, zones), { status: 409 });
  }
});

test("mixed, unpaid, assigned, expired and unallocated selections fail closed", async () => {
  const ids = ["1", "2"];
  for (const changes of [
    { branchId: "b", stockMovements: [{ ...order("2").stockMovements[0], branchStock: { branchId: "b", productId: "p" } }] },
    { deliveryZone: "Gubeng" }, { requestedSlotEnd: null }, { batchId: "existing" }, { status: "PENDING" },
    { fulfillmentMethod: "DIRECT_DELIVERY" }, { verifiedAt: null }, { payment: null },
    { payment: { ...order("2").payment, amount: new Prisma.Decimal(1) } },
    { stockMovements: [] }, { stockMovements: [{ ...order("2").stockMovements[0], movementType: "CANCELLATION" }] },
  ]) {
    const db = { order: { findMany: () => [order("1"), { ...order("2"), ...changes }] } };
    await assert.rejects(quoteBatch(ids, db, zones), { status: 409 });
  }
  const db = { order: { findMany: () => ids.map(order) } };
  await assert.rejects(quoteBatch(ids, db, zones, new Date(slot.slotEnd)), { status: 409 });
  await assert.rejects(quoteBatch(ids, db, null), { status: 409 });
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
  const { costBreakdown: { version } } = await quoteBatch(orderIds, db, zones);
  const create = () => createBatch({ orderIds, version }, "admin", db, zones);
  orders[1].updatedAt = new Date(createdAt.getTime() + 1);
  await assert.rejects(create(), { status: 409 });
  assert.equal(batch, undefined);
  orders[1].updatedAt = createdAt;
  await create();
  await create();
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
  const { costBreakdown: { version } } = await quoteBatch(orderIds, db, zones);
  await assert.rejects(createBatch({ orderIds, version }, "admin", db, zones), { status: 409 });
});
