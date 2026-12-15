import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import test from "node:test";
import express from "express";
import cookieParser from "cookie-parser";
import { Prisma } from "@prisma/client";

// This file runs alone under node --test. Unexpected Prisma calls cannot connect to a database.
process.env.DATABASE_URL = "invalid-objective-16-mocked-database";
process.env.JWT_SECRET = randomBytes(32).toString("hex");
const { default: prisma } = await import("../../lib/prisma.js");
const { COOKIE_NAME, signToken } = await import("../../lib/token.js");
const { errorHandler } = await import("../../middleware/error.js");
const { default: orderRoutes } = await import("./order.routes.js");

const id = "69c6acf8-e6db-4a7a-9ae8-15bf8fbdbeab";
const otherId = "310dc9de-c501-4be8-8067-8f73724d62f3";
const checkoutKey = "880f4d52-e49f-456e-b3cc-ce030ba3cb3e";
const customer = { id: "qa-owner", role: "CUSTOMER" };
const other = { id: "qa-other", role: "CUSTOMER" };
const admin = { id: "qa-admin", role: "ADMIN" };
const decimal = (value) => new Prisma.Decimal(value);

function replaceClientProperty(t, name, value) {
  const original = prisma[name];
  t.after(() => { prisma[name] = original; });
  prisma[name] = value;
  assert.equal(prisma[name], value);
}

test("order confirmation routes enforce ownership and return persisted snapshots with no writes", async (t) => {
  const users = new Map([customer, other, admin].map((user) => [user.id, user]));
  const snapshot = {
    id, orderCode: "MF-FIXTURE", createdAt: new Date("2026-01-01T00:00:00Z"),
    status: "CANCELLED", fulfillmentMethod: "DIRECT_DELIVERY",
    subtotal: decimal("20.50"), shippingFee: decimal("5.75"), totalAmount: decimal("26.25"),
    branch: { id: otherId, code: "DEMO-QA", name: "Cabang Uji" },
    items: [{
      productId: otherId, productNameSnapshot: "Nama saat checkout", quantity: 2,
      unitPrice: decimal("10.25"), subtotal: decimal("20.50"),
    }],
  };
  let detailReads = 0;
  let recoveryReads = 0;
  let unavailable = false;
  // Prisma supplies model methods through proxies. Install plain delegates as test fixtures.
  const userLookup = t.mock.fn(({ where }) => users.get(where.id) ?? null);
  const orderLookup = t.mock.fn(({ where, select }) => {
    assert.equal(select.recipientPhone, undefined);
    assert.equal(select.checkoutKey, undefined);
    assert.equal(select.statusHistory, undefined);
    if (where.customerId_checkoutKey) {
      recoveryReads += 1;
      return where.customerId_checkoutKey.customerId === customer.id &&
        where.customerId_checkoutKey.checkoutKey === checkoutKey ? snapshot : null;
    }
    detailReads += 1;
    if (unavailable) throw Object.assign(new Error("QA database error"), { code: "P1001" });
    return where.id === id && where.customerId === customer.id ? snapshot : null;
  });
  // Simulate a current catalog price unrelated to the stored item snapshot.
  const catalogRead = t.mock.fn(() => [{ price: decimal("99.99") }]);
  const transaction = t.mock.fn(() => {
    throw new Error("Read-only confirmation opened a write transaction");
  });
  replaceClientProperty(t, "user", { findUnique: userLookup });
  replaceClientProperty(t, "order", { findUnique: orderLookup });
  replaceClientProperty(t, "product", { findMany: catalogRead });
  replaceClientProperty(t, "$transaction", transaction);
  assert.equal(prisma.user.findUnique, userLookup);
  assert.equal(prisma.order.findUnique, orderLookup);

  const app = express();
  app.use(cookieParser());
  app.use("/api/orders", orderRoutes);
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port + "/api/orders";

  function get(suffix, user) {
    const headers = user ? { Cookie: COOKIE_NAME + "=" + signToken(user) } : {};
    return fetch(base + suffix, { headers });
  }

  const guest = await get("/" + id);
  assert.equal(guest.status, 401);
  assert.equal(guest.headers.get("cache-control"), "no-store");
  assert.equal((await get("/" + id, admin)).status, 403);
  assert.equal((await get("/invalid", customer)).status, 400);
  assert.equal((await get("/?unexpected=1", customer)).status, 400);
  assert.equal(detailReads, 0);

  const nonOwned = await get("/" + id, other);
  const missing = await get("/" + otherId, customer);
  assert.equal(nonOwned.status, 404);
  assert.equal(missing.status, 404);
  assert.deepEqual(await nonOwned.json(), await missing.json());

  const response = await get("/" + id.toUpperCase(), customer);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json();
  const { order } = body.data;
  assert.equal(order.status, "CANCELLED");
  assert.equal(order.items[0].productName, "Nama saat checkout");
  assert.equal(order.items[0].unitPrice, "10.25");
  assert.equal(order.items[0].lineSubtotal, "20.50");
  assert.equal(order.subtotal, "20.50");
  assert.equal(order.shippingFee, "5.75");
  assert.equal(order.totalAmount, "26.25");
  assert.equal(order.recipientName, undefined);
  assert.equal(order.checkoutKey, undefined);
  assert.equal(order.paymentStatus, undefined);

  // The fixture serves only persisted order snapshots. There are no live product or tariff inputs.
  assert.deepEqual(await (await get("/" + id, customer)).json(), body);
  assert.deepEqual(await (await get("/by-checkout-key/" + checkoutKey, customer)).json(), body);
  assert.equal(recoveryReads, 1);
  assert.equal((await get("/by-checkout-key/" + checkoutKey, other)).status, 404);

  unavailable = true;
  const failed = await get("/" + id, customer);
  assert.equal(failed.status, 503);
  assert.equal(failed.headers.get("cache-control"), "no-store");
  assert.doesNotMatch(await failed.text(), /QA database error/);
  unavailable = false;
  assert.deepEqual(await (await get("/" + id, customer)).json(), body);
  assert.equal(catalogRead.mock.callCount(), 0);
  assert.equal(transaction.mock.callCount(), 0);
});
