import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import cookieParser from "cookie-parser";
import express from "express";

process.env.DATABASE_URL = "invalid-objective-20-mocked-database";
process.env.JWT_SECRET = randomBytes(32).toString("hex");
const { default: prisma } = await import("../../lib/prisma.js");
const { COOKIE_NAME, signToken } = await import("../../lib/token.js");
const { default: routes } = await import("./inventory.routes.js");
const { branchQuery, historyQuery, overviewQuery } = await import("./inventory.validation.js");
const { businessDates, getInventoryPair, listInventory, listMovements, stockStatus } = await import("./inventory.service.js");

const branch = { id: "11111111-1111-4111-8111-111111111111", code: "QA", name: "QA", isActive: true };
const category = { id: "22222222-2222-4222-8222-222222222222", name: "QA" };
const product = { id: "33333333-3333-4333-8333-333333333333", sku: "QA-20", name: "QA", category, lowStockThreshold: 3, isActive: true };
const snapshot = (tx) => ({ $transaction(callback, options) {
  assert.equal(options.isolationLevel, "RepeatableRead");
  return callback(tx);
} });

test("four stock states distinguish absent stock from zero and handle a zero threshold", () => {
  assert.equal(stockStatus(null, 3), "NOT_CONFIGURED");
  assert.equal(stockStatus(0, 3), "OUT_OF_STOCK");
  assert.equal(stockStatus(3, 3), "LOW_STOCK");
  assert.equal(stockStatus(4, 3), "IN_STOCK");
  assert.equal(stockStatus(1, 0), "IN_STOCK");
});

test("query schemas bound product and branch pages and reject unknown fields or reversed dates", () => {
  assert.deepEqual(overviewQuery.parse({}), { page: 1, limit: 20, search: "", productStatus: "active", branchPage: 1 });
  for (const query of [{ search: "x".repeat(101) }, { page: "0" }, { limit: "51" }, {
    categoryId: "invalid", stockStatus: "LOW_STOCK",
  }, { branchPage: "2" }]) assert.equal(branchQuery.safeParse(query).success, false);
  assert.equal(historyQuery.safeParse({ from: "2026-12-16", to: "2026-12-15" }).success, false);
  assert.equal(historyQuery.safeParse({ movementType: "SALE" }).success, true);
});

test("inventory filters before paging, sums across the filtered set, and batches page data", async () => {
  const query = overviewQuery.parse({
    search: "QA_%", categoryId: category.id, stockStatus: "NOT_CONFIGURED", page: "2", limit: "1", branchPage: "3",
  });
  const secondBranch = { ...branch, id: category.id };
  const queries = [];
  const result = await listInventory(query, null, snapshot({
    branch: {
      findMany(args) {
        assert.equal(args.skip, 12);
        assert.equal(args.take, 6);
        assert.deepEqual(args.where, { isActive: true });
        return [branch, secondBranch];
      },
      count: () => 14,
    },
    $queryRaw(parts, sql) {
      queries.push(parts.join(""));
      assert.match(sql.sql, /filtered AS .*configured < /s);
      assert.ok(sql.values.includes("%QA\\_\\%%"));
      assert.ok(sql.values.includes(category.id));
      return [{
        ids: [product.id], products: 2n, configured: 1n, empty_count: 1n, low_count: 0n, in_stock: 0n, units: "0",
      }];
    },
    product: { findMany({ where }) { assert.deepEqual(where.id.in, [product.id]); return [product]; } },
    branchStock: { findMany({ where }) {
      assert.deepEqual(where.branchId.in, [branch.id, secondBranch.id]);
      return [{ id: "stock", branchId: branch.id, productId: product.id, stockQuantity: 0, updatedAt: new Date() }];
    } },
  }));
  assert.equal(queries.length, 1);
  assert.match(queries[0], /ORDER BY name ASC, id ASC\s+OFFSET /);
  assert.deepEqual(result.meta, { page: 2, limit: 1, total: 2, totalPages: 2 });
  assert.equal(result.branchMeta.totalPages, 3);
  assert.deepEqual(result.summary, { products: 2, pairs: 4, configured: 1, unconfigured: 3,
    outOfStock: 1, lowStock: 0, inStock: 0, units: "0" });
  assert.deepEqual(result.items[0].stocks.map(({ quantity, status }) => [quantity, status]),
    [[0, "OUT_OF_STOCK"], [null, "NOT_CONFIGURED"]]);
});

test("pair detail keeps inactive records readable without creating a stock row", async () => {
  const pair = await getInventoryPair({ branchId: branch.id, productId: product.id }, snapshot({
    branch: { findUnique: () => ({ ...branch, isActive: false }) },
    product: { findUnique: () => product },
    branchStock: { findUnique: () => null },
  }));
  assert.equal(pair.branch.isActive, false);
  assert.deepEqual(pair.stock, { branchId: branch.id, id: null, quantity: null, status: "NOT_CONFIGURED",
    updatedAt: null, auditVersion: null });
});

test("WIB dates are inclusive at start and exclusive at the next midnight, with SALE history retained", async () => {
  const query = historyQuery.parse({ branchId: branch.id, productId: product.id, search: "qa",
    movementType: "SALE", from: "2026-12-15", to: "2026-12-15", page: "2", limit: "1" });
  const dates = businessDates(query.from, query.to);
  assert.equal(dates.gte.toISOString(), "2026-12-14T17:00:00.000Z");
  assert.equal(dates.lt.toISOString(), "2026-12-15T17:00:00.000Z");
  const result = await listMovements(query, snapshot({ stockMovement: {
    count({ where }) {
      assert.equal(where.movementType, "SALE");
      assert.equal(where.branchStock.branchId, branch.id);
      assert.equal(where.branchStock.productId, product.id);
      assert.deepEqual(where.createdAt, dates);
      return 2;
    },
    findMany({ orderBy, select, skip, take }) {
      assert.deepEqual(orderBy, [{ createdAt: "desc" }, { id: "desc" }]);
      assert.equal(skip, 1);
      assert.equal(take, 1);
      assert.deepEqual(Object.keys(select.order.select), ["orderCode"]);
      return [{ id: "sale", movementType: "SALE", quantityChange: -1, stockBefore: 2, stockAfter: 1,
        branchStock: { branch, product }, changedBy: { name: "QA" }, order: { orderCode: "QA-ORDER" } }];
    },
  } }));
  assert.equal(result.items[0].orderCode, "QA-ORDER");
  assert.equal(result.items[0].quantityChange, -1);
});

test("inventory routes bind the verified ADMIN session and send no-store", async (t) => {
  const admin = { id: "qa-admin", role: "ADMIN" };
  const customer = { id: "qa-customer", role: "CUSTOMER" };
  const original = prisma.user;
  prisma.user = { findUnique: ({ where }) => [admin, customer].find(({ id }) => id === where.id) };
  t.after(() => { prisma.user = original; });
  const app = express().use(express.json(), cookieParser()).use("/api/admin", routes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}/api/admin/inventory`;
  for (const [user, expected, code] of [[null, null, 401], [customer, null, 403], [admin, customer.id, 403], [admin, admin.id, 400]]) {
    const res = await fetch(base + "/movements?limit=999", { headers: {
      ...(user && { Cookie: COOKIE_NAME + "=" + signToken(user) }),
      ...(expected && { "X-Checkout-Account": expected }),
    } });
    assert.equal(res.status, code);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.equal((await res.json()).success, false);
  }
  const origin = process.env.CLIENT_URL || "http://localhost:5173";
  for (const [user, account, requestOrigin, code] of [
    [null, admin.id, origin, 401], [customer, customer.id, origin, 403],
    [admin, customer.id, origin, 403], [admin, admin.id, "https://invalid.example", 403],
    [admin, admin.id, origin, 400],
  ]) {
    const res = await fetch(base + `/branches/${branch.id}/products/${product.id}/movements`, {
      method: "POST", headers: {
        "Content-Type": "application/json", Origin: requestOrigin, "X-Checkout-Account": account,
        ...(user && { Cookie: COOKIE_NAME + "=" + signToken(user) }),
      }, body: JSON.stringify({ operation: "SALE" }),
    });
    assert.equal(res.status, code);
    assert.equal(res.headers.get("cache-control"), "no-store");
  }
});
