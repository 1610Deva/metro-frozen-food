import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import cookieParser from "cookie-parser";
import express from "express";
import { Prisma } from "@prisma/client";

// This test uses mock delegates only. An invalid URL prevents accidental DB access.
process.env.DATABASE_URL = "invalid-objective-18-mocked-database";
process.env.JWT_SECRET = randomBytes(32).toString("hex");
const { default: prisma } = await import("../../lib/prisma.js");
const { signToken, COOKIE_NAME } = await import("../../lib/token.js");
const { errorHandler } = await import("../../middleware/error.js");
const { default: adminRoutes } = await import("./admin.routes.js");
const { getAdminOverview, jakartaDay } = await import("./admin-overview.service.js");

const justBefore = new Date("2026-12-31T16:59:59.999Z");
const midnight = new Date("2026-12-31T17:00:00.000Z");

test("WIB midnight advances the business date and yields inclusive/exclusive UTC bounds", () => {
  assert.deepEqual(jakartaDay(justBefore), {
    businessDate: "2026-12-31",
    start: new Date("2026-12-30T17:00:00.000Z"),
    end: midnight,
  });
  assert.deepEqual(jakartaDay(midnight), {
    businessDate: "2027-01-01",
    start: midnight,
    end: new Date("2027-01-01T17:00:00.000Z"),
  });
});

test("overview reads one snapshot, uses payment verification date and returns bounded safe summaries", async () => {
  const amount = new Prisma.Decimal("9999999999.99");
  const day = { gte: midnight, lt: jakartaDay(midnight).end };
  const branch = { id: "branch", code: "DEMO-TEST", name: "Cabang sintetis" };
  const sampleOrders = [
    { createdAt: justBefore, status: "PENDING", payment: { status: "PAID", method: "BANK_TRANSFER", verifiedAt: midnight, amount } },
    { createdAt: midnight, status: "CANCELLED", payment: null },
    { createdAt: midnight, status: "PENDING", payment: { status: "AWAITING_VERIFICATION", method: "BANK_TRANSFER", verifiedAt: null, amount } },
    { createdAt: midnight, status: "PENDING", payment: { status: "PENDING_PAYMENT", method: "COD", verifiedAt: null, amount } },
    { createdAt: midnight, status: "PENDING", payment: { status: "PAID", method: "COD", verifiedAt: midnight, amount: new Prisma.Decimal("0.02") } },
    { createdAt: day.lt, status: "PENDING", payment: { status: "PAID", method: "COD", verifiedAt: day.lt, amount } },
    { createdAt: justBefore, status: "PENDING", payment: null },
  ];
  const orderQueries = [];
  const db = {
    $transaction: (read, options) => {
      assert.deepEqual(options, { isolationLevel: "RepeatableRead" });
      // Only read methods are provided, so an unexpected write fails this test.
      return read({
        order: {
          count: ({ where }) => {
            orderQueries.push(where);
            if (where.createdAt) {
              assert.deepEqual(where.createdAt, day);
              return sampleOrders.filter(({ createdAt }) => createdAt >= day.gte && createdAt < day.lt).length;
            }
            assert.equal(where.status, "PENDING");
            const pending = sampleOrders.filter(({ status }) => status === where.status);
            if (!where.payment) return pending.length;
            const relation = where.payment.is;
            if (relation === null) return pending.filter(({ payment }) => !payment).length;
            if (relation.status) return pending.filter(({ payment }) => payment?.status === relation.status).length;
            assert.deepEqual(relation.method.in, ["COD", "PAY_AT_STORE"]);
            return pending.filter(({ payment }) => relation.method.in.includes(payment?.method)).length;
          },
          findMany: ({ take, orderBy, select }) => {
            assert.equal(take, 5);
            assert.deepEqual(orderBy, [{ createdAt: "desc" }, { id: "desc" }]);
            assert.deepEqual(Object.keys(select).sort(), [
              "branch", "createdAt", "customer", "fulfillmentMethod", "id", "orderCode", "payment", "status", "totalAmount",
            ]);
            assert.deepEqual(select.customer.select, { name: true });
            assert.deepEqual(select.payment.select, { method: true, status: true });
            return [{
              id: "order", orderCode: "ORD-SYNTHETIC", createdAt: midnight, customer: { name: "Pelanggan uji" },
              branch, fulfillmentMethod: "SELF_PICKUP", status: "PENDING", payment: null, totalAmount: amount,
            }];
          },
        },
        payment: {
          aggregate: ({ where, _sum }) => {
            assert.deepEqual(where, { status: "PAID", verifiedAt: day });
            assert.deepEqual(_sum, { amount: true });
            const qualifying = sampleOrders.map(({ payment }) => payment)
              .filter((payment) => payment?.status === where.status && payment.verifiedAt >= day.gte && payment.verifiedAt < day.lt);
            return { _sum: { amount: qualifying.reduce((total, payment) => total.plus(payment.amount), new Prisma.Decimal(0)) } };
          },
        },
        branch: { count: ({ where }) => {
          assert.deepEqual(where, { isActive: true });
          return 2;
        } },
        deliveryBatch: {
          findMany: ({ where, take, orderBy, select }) => {
            assert.deepEqual(where, { slotStart: { lt: day.lt }, slotEnd: { gt: day.gte } });
            assert.equal(take, 11);
            assert.deepEqual(orderBy, [{ slotStart: "asc" }, { id: "asc" }]);
            assert.deepEqual(select._count.select, { orders: true });
            assert.equal(select.createdAt, undefined);
            return Array.from({ length: 11 }, (_, index) => ({
              id: `batch-${index}`, batchCode: `BATCH-${index}`, status: "CREATED",
              branch, zoneCode: "ZONE-TEST", slotStart: justBefore, slotEnd: day.lt, _count: { orders: 3 },
            }));
          },
        },
      });
    },
  };
  const data = await getAdminOverview(midnight, db);
  assert.equal(data.generatedAt, midnight.toISOString());
  assert.equal(data.timezone, "Asia/Jakarta");
  assert.equal(orderQueries.length, 5);
  assert.deepEqual(data.metrics, {
    ordersToday: 4, verifiedPaymentsToday: "10000000000.01", pendingOrders: 6,
    pendingBreakdown: { withoutPayment: 1, awaitingVerification: 1, cashSubmitted: 3 },
    batchReady: { count: null, reason: "BATCH_ELIGIBILITY_UNAVAILABLE" },
  });
  assert.deepEqual(data.branchSummary, { active: 2 });
  assert.equal(data.recentOrders[0].totalAmount, "9999999999.99");
  assert.equal(data.recentOrders[0].customerName, "Pelanggan uji");
  assert.equal(data.recentOrders[0].customer, undefined);
  assert.equal(data.dailyBatchSummary.hasMore, true);
  assert.equal(data.dailyBatchSummary.batches.length, 10);
  assert.equal(data.dailyBatchSummary.batches[0].orderCount, 3);
});

test("overview requires ADMIN, protects the active account, and distinguishes zero from DB failure", async (t) => {
  const admin = { id: "test-admin", role: "ADMIN" };
  const customer = { id: "test-customer", role: "CUSTOMER" };
  let transactions = 0;
  let fail = false;
  const replacements = {
    user: { findUnique: ({ where }) => [admin, customer].find(({ id }) => id === where.id) },
    $transaction: (read) => {
      transactions += 1;
      if (fail) throw Object.assign(new Error("mock infrastructure details"), { code: "P1001" });
      return read({
        order: { count: () => 0, findMany: () => [] },
        payment: { aggregate: () => ({ _sum: { amount: null } }) },
        branch: { count: () => 0 },
        deliveryBatch: { findMany: () => [] },
      });
    },
  };
  for (const [key, value] of Object.entries(replacements)) {
    const original = prisma[key];
    prisma[key] = value;
    t.after(() => { prisma[key] = original; });
  }

  const app = express();
  app.use(cookieParser());
  app.use("/api/admin", adminRoutes);
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, "listening");
  const url = `http://127.0.0.1:${server.address().port}/api/admin/overview`;
  const get = (user, expected) => fetch(url, { headers: {
    ...(user && { Cookie: `${COOKIE_NAME}=${signToken(user)}` }),
    ...(expected && { "X-Checkout-Account": expected }),
  } });

  for (const [user, expected, status] of [[null, null, 401], [customer, null, 403], [admin, "other-admin", 403]]) {
    const response = await get(user, expected);
    assert.equal(response.status, status);
    assert.equal(response.headers.get("cache-control"), "no-store");
    await response.json();
  }
  assert.equal(transactions, 0);
  const success = await get(admin, admin.id);
  assert.equal(success.status, 200);
  assert.equal(success.headers.get("cache-control"), "no-store");
  const { data } = await success.json();
  assert.equal(data.metrics.verifiedPaymentsToday, "0.00");
  assert.equal(data.metrics.ordersToday, 0);
  assert.deepEqual(data.recentOrders, []);
  assert.deepEqual(data.dailyBatchSummary, { available: true, hasMore: false, batches: [] });

  fail = true;
  const unavailable = await get(admin);
  assert.equal(unavailable.status, 503);
  const body = await unavailable.json();
  assert.equal(body.success, false);
  assert.equal(body.data, undefined);
  assert.doesNotMatch(body.message, /infrastructure details/);
});
