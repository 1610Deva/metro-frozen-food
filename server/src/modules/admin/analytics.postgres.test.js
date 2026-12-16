import assert from "node:assert/strict";
import test from "node:test";
import { PrismaClient } from "@prisma/client";
import { getAnalytics } from "./analytics.service.js";

// Read only. The lead supplies a dedicated fixture database as described in tests/OBJECTIVE-27-QA.md.
const url = process.env.METRO_ANALYTICS_QA_URL;

test("PostgreSQL aggregates match the isolated Objective 27 fixture", {
  skip: !url && "Requires the separate Objective 27 QA database",
}, async t => {
  const db = new PrismaClient({ datasourceUrl: url });
  t.after(() => db.$disconnect());
  const range = { from: "2026-12-16", to: "2026-12-17" };
  const branch = await db.branch.findUniqueOrThrow({ where: { code: "QA-A" }, select: { id: true } });
  const report = await getAnalytics(range, new Date(), db);
  assert.equal(report.orders.total, 6);
  assert.equal(report.orders.completed, 2);
  assert.equal(report.orders.fulfillment.BATCH_DELIVERY, 2);
  assert.equal(report.orders.statuses.REJECTED, 1);
  assert.deepEqual(report.payments, {
    verified: "450.30", average: "150.10", paidOrders: 3,
    trend: [{ date: range.from, amount: "100.10" }, { date: range.to, amount: "350.20" }],
  });
  assert.deepEqual(report.products, [
    { name: "X baru", units: 3, amount: "270.30" },
    { name: "Y", units: 3, amount: "150.00" },
  ]);
  assert.deepEqual(report.branches.map(b => [b.code, b.orders, b.completed, b.verified]),
    [["QA-A", 5, 1, "300.30"], ["QA-B", 1, 1, "150.00"]]);
  assert.equal(report.batches.total, 2);
  assert.equal(report.batches.groupedOrders, 2);
  assert.deepEqual(report.batches.estimates, {
    combined: "21000.00", separate: "30000.00", savings: "9000.00", percent: "30.00",
  });
  assert.equal(report.inventory.lowStock, 1);
  assert.equal(report.inventory.items[0].quantity, 2);
  assert.equal(report.inventory.unconfigured, 1);
  assert.equal(report.inventory.outOfStock, 1);

  const scoped = await getAnalytics({ ...range, branchId: branch.id }, new Date(), db);
  assert.equal(scoped.orders.total, 5);
  assert.equal(scoped.payments.verified, "300.30");
  assert.equal(scoped.products.length, 1);
  assert.equal(scoped.branches.length, 1);
  assert.equal(scoped.batches.total, 1);
  assert.equal(scoped.inventory.unconfigured, 0);

  const partial = await getAnalytics({ from: "2026-12-18", to: "2026-12-18" }, new Date(), db);
  assert.equal(partial.batches.unavailable, "INCOMPLETE_COSTS");
  assert.equal(partial.batches.estimates, null);
  const empty = await getAnalytics({ from: "2026-12-19", to: "2026-12-19" }, new Date(), db);
  assert.equal(empty.orders.total, 0);
  assert.equal(empty.payments.average, null);
  assert.deepEqual(empty.inventory, report.inventory);
});
