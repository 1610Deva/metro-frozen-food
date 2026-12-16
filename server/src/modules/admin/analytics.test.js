import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import cookieParser from "cookie-parser";
import express from "express";
import { Prisma } from "@prisma/client";

process.env.DATABASE_URL = "invalid-objective-27-mocks-only";
process.env.JWT_SECRET = randomBytes(32).toString("hex");
const { default: prisma } = await import("../../lib/prisma.js");
const { signToken, COOKIE_NAME } = await import("../../lib/token.js");
const { default: router } = await import("./admin.routes.js");
const { analyticsQuery, batchSummary, paymentSummary, reportPeriod } = await import("./analytics.service.js");

const money = value => new Prisma.Decimal(value);
const range = { from: "2026-12-31", to: "2027-01-01" };
const now = new Date("2026-12-31T17:00:00.000Z");

test("WIB defaults to 30 inclusive days and uses the next midnight as an exclusive end", () => {
  const defaults = reportPeriod({}, now);
  assert.equal(defaults.dates.length, 30);
  assert.equal(defaults.dates[0], "2026-12-03");
  assert.equal(defaults.dates.at(-1), "2027-01-01");
  const period = reportPeriod(range, now);
  assert.deepEqual(period.dates, [range.from, range.to]);
  assert.equal(period.start.toISOString(), "2026-12-30T17:00:00.000Z");
  assert.equal(period.end.toISOString(), "2027-01-01T17:00:00.000Z");
  assert.ok(analyticsQuery.safeParse({ from: "2026-01-01", to: "2026-03-31" }).success);
  for (const query of [{ from: range.from }, { to: range.to }, { from: "2026-01-01", to: "2026-04-01" },
    { from: range.to, to: range.from }, { ...range, to: "2027-02-29" }, { branchId: "bad" }, { userId: "other" }]) {
    assert.equal(analyticsQuery.safeParse(query).success, false);
  }
});

test("trend fills empty days and the average uses paid order count, including zero-value payments", () => {
  const dates = ["2026-12-30", range.from, range.to];
  const result = paymentSummary(dates, [
    { date: range.to, amount: money("0.02"), count: 1n },
    { date: range.from, amount: money("9999999999.99"), count: 1n },
  ]);
  assert.deepEqual(result.trend.map(row => row.amount), ["0.00", "9999999999.99", "0.02"]);
  assert.equal(result.verified, "10000000000.01");
  assert.equal(result.average, "5000000000.01");
  assert.equal(paymentSummary(dates, []).average, null);
  assert.equal(paymentSummary(dates, [{ date: range.to, amount: money(0), count: 1n }]).average, "0.00");
});

function group(status, separate, combined) {
  return { status, _count: { _all: 1, estimatedCost: Number(combined != null), separateEstimatedCost: Number(separate != null) },
    _sum: { estimatedCost: combined == null ? null : money(combined),
      separateEstimatedCost: separate == null ? null : money(separate) } };
}

test("batch estimates use stored amounts, exclude cancellations and never silently sum partial history", () => {
  const cancelled = group("CANCELLED", null, null);
  const pair = group("COMPLETED", 30000, 21000);
  const result = batchSummary([cancelled, pair, group("CREATED", 45000, 24000)], 5);
  assert.equal(result.total, 3);
  assert.equal(result.eligible, 2);
  assert.equal(result.groupedOrders, 5);
  assert.deepEqual(result.estimates, { separate: "75000.00", combined: "45000.00", savings: "30000.00", percent: "40.00" });
  assert.equal(batchSummary([cancelled], 0).estimates, null);
  assert.equal(batchSummary([], 0).unavailable, "NO_BATCHES");
  for (const partial of [group("CREATED", 100, null), group("CREATED", null, 200)]) {
    const report = batchSummary([pair, partial], 4);
    assert.equal(report.unavailable, "INCOMPLETE_COSTS");
    assert.equal(report.estimates, null);
  }
  assert.equal(batchSummary([group("CREATED", 0, 10)], 2).estimates.percent, null);
  assert.equal(batchSummary([group("COMPLETED", 40, 45)], 2).estimates.percent, "-12.50");
});

test("only ADMIN can read a scoped, no-store report, invalid filters fail before aggregation", async t => {
  const admin = { id: "qa-admin", role: "ADMIN" };
  const customer = { id: "qa-customer", role: "CUSTOMER" };
  const branchId = randomUUID();
  let reads = 0;
  const originalUser = prisma.user;
  const originalTransaction = prisma.$transaction;
  prisma.user = { findUnique: ({ where }) => where.id === admin.id ? admin : customer };
  prisma.$transaction = (run, options) => {
    reads++;
    assert.equal(options.isolationLevel, "RepeatableRead");
    const where = { branchId, createdAt: {
      gte: new Date("2026-12-30T17:00:00Z"), lt: new Date("2027-01-01T17:00:00Z"),
    } };
    const rows = [[], [], [], [{ low: 0n, empty: 0n, unconfigured: 2n }], []];
    return run({
      branch: { findUnique: ({ where }) => where.id === branchId ?
        { id: branchId, name: "Cabang uji", code: "QA", isActive: true } : null },
      order: {
        groupBy: query => { assert.deepEqual(query.where, where); return []; },
        count: query => {
          assert.deepEqual(query.where.batch.is, { ...where, status: { not: "CANCELLED" } });
          return 0;
        },
      },
      deliveryBatch: { groupBy: query => { assert.deepEqual(query.where, where); return []; } },
      $queryRaw(strings, ...params) {
        const query = Prisma.sql(strings, ...params);
        assert.ok(query.values.includes(branchId));
        assert.ok(!query.text.includes(branchId));
        return rows.shift();
      },
    });
  };
  t.after(() => { prisma.user = originalUser; prisma.$transaction = originalTransaction; });
  const app = express();
  app.use(cookieParser());
  app.use("/api/admin", router);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + "/api/admin/analytics";
  const get = (user, query = "", account = user?.id) => fetch(url + query, {
    headers: user ? { Cookie: COOKIE_NAME + "=" + signToken(user), "X-Checkout-Account": account } : {},
  });
  for (const [user, code, account] of [[null, 401], [customer, 403], [admin, 403, "other"]]) {
    const response = await get(user, "", account);
    assert.equal(response.status, code);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
  for (const query of ["?extra=1", "?from=bad", "?branchId=1&branchId=2"]) {
    assert.equal((await get(admin, query)).status, 400);
  }
  assert.equal(reads, 0);
  assert.equal((await get(admin, "?branchId=" + randomUUID())).status, 404);
  const response = await get(admin, "?" + new URLSearchParams({ ...range, branchId }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const { data } = await response.json();
  assert.equal(data.orders.total, 0);
  assert.equal(data.payments.verified, "0.00");
  assert.equal(data.inventory.unconfigured, 2);
  assert.equal(data.batches.estimates, null);
  assert.doesNotMatch(JSON.stringify(data), /recipient|customer|address|phone|proof/i);
});
