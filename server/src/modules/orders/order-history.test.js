import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import cookieParser from "cookie-parser";
import { Prisma } from "@prisma/client";

process.env.DATABASE_URL = "invalid-objective-17-mocked-database";
process.env.JWT_SECRET = randomBytes(32).toString("hex");
const { default: prisma } = await import("../../lib/prisma.js");
const { COOKIE_NAME, signToken } = await import("../../lib/token.js");
const { default: routes } = await import("./order.routes.js");
const id = "69c6acf8-e6db-4a7a-9ae8-15bf8fbdbeab";
const amount = new Prisma.Decimal("25.37");
const row = {
  id, orderCode: "ORD-SYNTHETIC", createdAt: new Date("2026-01-01T00:00:00Z"),
  status: "PENDING", fulfillmentMethod: "DIRECT_DELIVERY", subtotal: amount,
  shippingFee: new Prisma.Decimal("0.00"), totalAmount: amount, branch: { id, name: "Cabang uji" },
  _count: { items: 1 }, items: [{ productId: id, productNameSnapshot: "Nama saat checkout", quantity: 3, unitPrice: amount, subtotal: amount }],
};

test("history routes read only scoped snapshots, enforce filters and omit internal fields", async t => {
  const users = [
    { id: "owner", role: "CUSTOMER" }, { id: "other", role: "CUSTOMER" }, { id: "admin", role: "ADMIN" },
  ];
  let payment = null;
  let status = "PENDING";
  let query;
  const tx = {
    order: {
      count: ({ where }) => where.customerId === "owner" ? 11 : 0,
      findMany: (args) => {
        query = args;
        assert.equal(args.select.recipientName, undefined);
        assert.equal(args.select.checkoutKey, undefined);
        assert.equal(args.select.payment.select.proofObjectKey, undefined);
        return args.where.customerId === "owner" ? [{ ...row, payment, status }] : [];
      },
    },
    orderItem: { groupBy: ({ where }) => {
      assert.deepEqual(where.orderId.in, [id]);
      return [{ orderId: id, _sum: { quantity: 3 } }];
    } },
  };
  const replacements = {
    user: { findUnique: ({ where }) => users.find(user => user.id === where.id) },
    order: { findUnique: ({ where, select }) => {
      if (where.id !== id || where.customerId !== "owner") return null;
      if (select.statusHistory) {
        assert.deepEqual(Object.keys(select.statusHistory.select).sort(), ["changedAt", "newStatus", "previousStatus"]);
        assert.deepEqual(select.statusHistory.orderBy, [{ changedAt: "asc" }, { id: "asc" }]);
        return { statusHistory: [{ previousStatus: null, newStatus: "PENDING", changedAt: row.createdAt }] };
      }
      return { ...row, recipientName: "Penerima uji", deliveryAddress: "Alamat sintetis" };
    } },
    $transaction: (callback, options) => {
      assert.equal(options.isolationLevel, "RepeatableRead");
      return callback(tx);
    },
  };
  for (const [key, value] of Object.entries(replacements)) {
    const original = prisma[key];
    prisma[key] = value;
    t.after(() => { prisma[key] = original; });
  }
  const app = express();
  app.use(cookieParser(), routes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, "listening");
  const get = (path, user) => fetch("http://127.0.0.1:" + server.address().port + path, {
    headers: user ? { Cookie: COOKIE_NAME + "=" + signToken(user) } : {},
  });
  const [owner, other, admin] = users;
  assert.equal((await get("/")).status, 401);
  assert.equal((await get("/", admin)).status, 403);
  for (const invalid of ["page=0", "limit=51", "status=PAID", "page=1&page=2", "customerId=other"]) {
    assert.equal((await get("/?" + invalid, owner)).status, 400);
  }
  const response = await get("/?page=2&limit=5&search=%20SYNTH%20&category=awaiting-payment&paymentStatus=NONE", owner);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const { data } = await response.json();
  assert.equal(query.where.customerId, owner.id);
  assert.equal(query.skip, 5);
  assert.equal(query.take, 5);
  assert.deepEqual(query.orderBy, [{ createdAt: "desc" }, { id: "desc" }]);
  assert.equal(query.where.AND[0].status, "PENDING");
  assert.deepEqual(query.where.AND[1], { payment: { is: null } });
  assert.deepEqual(query.where.AND[2], { orderCode: { contains: "SYNTH", mode: "insensitive" } });
  assert.deepEqual(data.meta, { page: 2, limit: 5, total: 11, totalPages: 3 });
  assert.equal(data.orders[0].totalAmount, "25.37");
  assert.equal(data.orders[0].items[0].productName, "Nama saat checkout");
  assert.equal(data.orders[0].canResumePayment, true);
  assert.ok(query.where.AND[0].AND[0].OR.some(method =>
    method.fulfillmentMethod === "BATCH_DELIVERY" && method.requestedSlotEnd.gt instanceof Date));
  assert.equal(data.orders[0].payment, null);
  assert.deepEqual((await (await get("/", other)).json()).data.orders, []);

  row.fulfillmentMethod = "BATCH_DELIVERY";
  row.requestedSlotEnd = new Date("2020-01-03T10:00:00Z");
  const expired = (await (await get("/", owner)).json()).data.orders[0];
  assert.equal(expired.canResumePayment, false);
  row.fulfillmentMethod = "DIRECT_DELIVERY";
  delete row.requestedSlotEnd;

  payment = { method: "COD", status: "PENDING_PAYMENT", amount };
  assert.equal((await (await get("/", owner)).json()).data.orders[0].canResumePayment, false);
  payment = null;
  for (status of ["CANCELLED", "REJECTED"]) {
    assert.equal((await (await get("/", owner)).json()).data.orders[0].canResumePayment, false);
  }
  assert.equal((await get("/bad/history", owner)).status, 400);
  assert.equal((await get("/" + id + "/history", other)).status, 404);
  assert.equal((await get("/" + id, other)).status, 404);
  const detail = (await (await get("/" + id, owner)).json()).data.order;
  assert.equal(detail.recipientName, "Penerima uji");
  assert.equal(detail.deliveryAddress, "Alamat sintetis");
  assert.equal(detail.recipientPhone, undefined);
  const { history } = (await (await get("/" + id + "/history", owner)).json()).data;
  assert.deepEqual(Object.keys(history[0]).sort(), ["changedAt", "newStatus", "previousStatus"]);
});
