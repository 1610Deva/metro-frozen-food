import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import express from "express";
import cookieParser from "cookie-parser";
import { orderActions } from "./admin-order-policy.js";
import { demoBatchSlot } from "../../../../data-science/src/batchDelivery.js";
import { applyAdminOrderAction, getAdminOrder, listAdminOrders } from "./admin-orders.service.js";

const amount = new Prisma.Decimal("42000.00");
const now = new Date("2026-12-16T08:00:00Z");

function fixture({ status = "PENDING", method, paymentStatus, fulfillmentMethod = "SELF_PICKUP" } = {}) {
  const order = { id: "order", status, fulfillmentMethod, branchId: "branch", batchId: null,
    totalAmount: amount, subtotal: amount, shippingFee: new Prisma.Decimal(0), updatedAt: now,
    items: [{ productId: "product", productNameSnapshot: "Nugget QA", quantity: 2,
      unitPrice: amount.div(2), subtotal: amount }],
    payment: method ? { id: "payment", method, status: paymentStatus, amount, updatedAt: now,
      proofObjectKey: method === "BANK_TRANSFER" ? "private-object" : null } : null };
  const stock = { id: "stock", branchId: "branch", productId: "product", stockQuantity: 3, updatedAt: now };
  const movements = [{ movementType: "SALE", quantityChange: -2, stockBefore: 5, stockAfter: 3, branchStock: stock }];
  const calls = [];
  const tx = {
    order: { findUnique: async () => order, updateMany: async ({ data }) => {
      calls.push("order"); Object.assign(order, data); return { count: 1 };
    } },
    payment: { updateMany: async ({ where, data }) => {
      assert.equal(where.proofObjectKey, order.payment.proofObjectKey);
      calls.push("payment"); Object.assign(order.payment, data); return { count: 1 };
    } },
    paymentDecision: { findMany: async () => [], create: async ({ data }) => calls.push(data) },
    stockMovement: { findMany: async () => movements, create: async ({ data }) => calls.push(data) },
    branchStock: { updateMany: async ({ where, data }) => {
      assert.equal(where.stockQuantity, 3);
      assert.equal(data.stockQuantity, 5);
      calls.push("stock"); return { count: 1 };
    } },
    orderStatusHistory: { findMany: async () => [], create: async ({ data }) => calls.push(data) },
  };
  const isolation = [];
  const db = { $transaction: async (work, options) => { isolation.push(options.isolationLevel); return work(tx); } };
  return { order, db, tx, calls, movements, isolation };
}

function enableDemo(t) {
  for (const [key, value] of Object.entries({
    NODE_ENV: "test", METRO_BATCH_DEMO_ENABLED: "true", METRO_BATCH_DEMO_ZONES: JSON.stringify({ branch: ["Rungkut"] }),
  })) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
}

test("admin can move expired unassigned orders without changing payment, stock or order status", async t => {
  enableDemo(t);
  for (const status of ["PENDING", "WAITING_FOR_BATCH"]) {
    const f = fixture({ status, fulfillmentMethod: "BATCH_DELIVERY", method: "BANK_TRANSFER", paymentStatus: "PAID" });
    const createdAt = new Date("2020-01-01T06:00:00Z");
    const slot = demoBatchSlot("Rungkut", createdAt);
    Object.assign(f.order, { createdAt, deliveryZone: slot.zoneCode,
      requestedSlotStart: new Date(slot.slotStart), requestedSlotEnd: new Date(slot.slotEnd) });
    const { nextSlot, version, actions } = await getAdminOrder("order", f.db);
    assert.deepEqual(actions, ["RESCHEDULE"]);
    const input = { action: "RESCHEDULE", version, slotStart: nextSlot.slotStart };
    await assert.rejects(applyAdminOrderAction("order", "admin", { ...input, slotStart: slot.slotStart }, f.db), { status: 409 });
    await applyAdminOrderAction("order", "admin", input, f.db);
    assert.equal(f.order.status, status);
    assert.equal(f.order.requestedSlotStart.toISOString(), nextSlot.slotStart);
    assert.equal(f.order.requestedSlotEnd.toISOString(), nextSlot.slotEnd);
    assert.equal(f.order.payment.status, "PAID");
    assert.equal(f.calls.length, 2);
    assert.match(f.calls[1].changeNote, /Jadwal pengiriman/);
    assert.ok(!orderActions(f.order).includes("RESCHEDULE"));
    await assert.rejects(applyAdminOrderAction("order", "admin", input, f.db), { status: 409 });
    f.order.batchId = "assigned";
    assert.deepEqual(orderActions(f.order), []);
  }
});

test("verified batch enters the waiting pool and cannot be dispatched individually", async t => {
  enableDemo(t);
  const f = fixture({ method: "BANK_TRANSFER", paymentStatus: "AWAITING_VERIFICATION", fulfillmentMethod: "BATCH_DELIVERY" });
  assert.deepEqual(orderActions(f.order), ["REJECT_TRANSFER"]);
  const createdAt = new Date();
  const slot = demoBatchSlot("Rungkut", createdAt);
  Object.assign(f.order, { createdAt, deliveryZone: slot.zoneCode,
    requestedSlotStart: new Date(slot.slotStart), requestedSlotEnd: new Date(slot.slotEnd) });
  assert.deepEqual(orderActions(f.order), ["APPROVE_TRANSFER", "REJECT_TRANSFER"]);
  for (const action of ["APPROVE_TRANSFER", "CONFIRM"]) {
    const { version } = await getAdminOrder("order", f.db);
    await applyAdminOrderAction("order", "admin", { action, version }, f.db);
  }
  assert.equal(f.order.status, "WAITING_FOR_BATCH");
  assert.equal(f.order.verifiedById, "admin");
  assert.deepEqual(orderActions(f.order), []);
  assert.equal(f.calls.includes("stock"), false);
});

test("cash receipts require handoff state, completion requires payment, and batch stays read-only", () => {
  const cod = fixture({ method: "COD", paymentStatus: "PENDING_PAYMENT", fulfillmentMethod: "DIRECT_DELIVERY" }).order;
  assert.ok(orderActions(cod).includes("CONFIRM"));
  cod.status = "PROCESSING";
  assert.ok(orderActions(cod).includes("DISPATCH"));
  assert.ok(!orderActions(cod).includes("CONFIRM_CASH"));
  cod.status = "OUT_FOR_DELIVERY";
  assert.deepEqual(orderActions(cod), ["CONFIRM_CASH"]);
  cod.payment.status = "PAID";
  assert.deepEqual(orderActions(cod), ["COMPLETE"]);
  cod.fulfillmentMethod = "BATCH_DELIVERY";
  assert.deepEqual(orderActions(cod), []);
  const pickup = fixture({ status: "READY_FOR_PICKUP", method: "PAY_AT_STORE", paymentStatus: "PENDING_PAYMENT" }).order;
  assert.ok(orderActions(pickup).includes("CONFIRM_CASH"));
  assert.ok(!orderActions(pickup).includes("COMPLETE"));
});

test("transfer decision checks attempt and preserves independent order state and private key", async () => {
  const f = fixture({ method: "BANK_TRANSFER", paymentStatus: "AWAITING_VERIFICATION" });
  const detail = await getAdminOrder("order", f.db);
  assert.ok(!JSON.stringify(detail).includes("private-object"));
  f.order.payment.proofObjectKey = "new-object";
  await assert.rejects(applyAdminOrderAction("order", "admin", {
    action: "APPROVE_TRANSFER", version: detail.version,
  }, f.db), { status: 409 });
  const fresh = await getAdminOrder("order", f.db);
  const input = { version: fresh.version, action: "REJECT_TRANSFER", reason: "Nominal tidak sesuai" };
  assert.deepEqual(await applyAdminOrderAction("order", "admin", input, f.db), {
    status: "PENDING", paymentStatus: "REJECTED",
  });
  assert.equal(f.calls[2].actorId, "admin");
  assert.equal(f.calls[2].reason, input.reason);
  await assert.rejects(applyAdminOrderAction("order", "admin", input, f.db), { status: 409 });
  assert.equal(f.calls.length, 3);
});

test("cancellation restores exactly the verified SALE and replay writes nothing", async () => {
  const f = fixture();
  const detail = await getAdminOrder("order", f.db);
  assert.deepEqual(detail.restoration, [{ productId: "product", productName: "Nugget QA", quantity: 2 }]);
  const input = { action: "CANCEL", version: detail.version, reason: "Permintaan pelanggan" };
  await applyAdminOrderAction("order", "admin", input, f.db);
  assert.deepEqual(f.isolation, ["RepeatableRead", "Serializable"]);
  assert.equal(f.calls[2].movementType, "CANCELLATION");
  assert.equal(f.calls[2].stockBefore, 3);
  assert.equal(f.calls[2].stockAfter, 5);
  assert.equal(f.calls[2].quantityChange, 2);
  assert.equal(f.calls[3].newStatus, "CANCELLED");
  await assert.rejects(applyAdminOrderAction("order", "admin", input, f.db), { status: 409 });
  assert.equal(f.calls.length, 4);
});

test("unverified original allocation blocks the mutation before order and stock writes", async () => {
  const f = fixture();
  f.movements[0].quantityChange = -1;
  const detail = await getAdminOrder("order", f.db);
  assert.ok(detail.restorationIssue);
  await assert.rejects(applyAdminOrderAction("order", "admin", {
    action: "CANCEL", version: detail.version, reason: "Permintaan pelanggan",
  }, f.db), { status: 409 });
  assert.deepEqual(f.calls, []);
});

test("list filters precede pagination and money comes from historical order total", async () => {
  const query = { page: 2, limit: 1, search: "QA", paymentStatus: "NONE" };
  const db = { $transaction: (work) => work({ order: {
    findMany: async (request) => {
      assert.equal(request.skip, 1);
      assert.equal(request.take, 1);
      assert.deepEqual(request.where.payment, { is: null });
      assert.deepEqual(request.orderBy, [{ createdAt: "desc" }, { id: "desc" }]);
      return [{ id: "qa", totalAmount: amount }];
    },
    count: async ({ where }) => where.AND ? 0 : 2,
  } }) };
  const result = await listAdminOrders(query, db);
  assert.equal(result.items[0].totalAmount, "42000.00");
  assert.equal(result.summary.total, 2);
  assert.equal(result.meta.totalPages, 2);
});

test("transfer approval and COD receipt write a PAID audit without changing order status", async () => {
  for (const [settings, action] of [
    [{ method: "BANK_TRANSFER", paymentStatus: "AWAITING_VERIFICATION" }, "APPROVE_TRANSFER"],
    [{ status: "OUT_FOR_DELIVERY", method: "COD", paymentStatus: "PENDING_PAYMENT",
      fulfillmentMethod: "DIRECT_DELIVERY" }, "CONFIRM_CASH"],
  ]) {
    const f = fixture(settings);
    const detail = await getAdminOrder("order", f.db);
    await applyAdminOrderAction("order", "admin", { action, version: detail.version }, f.db);
    assert.equal(f.order.status, detail.status);
    assert.equal(f.order.payment.status, "PAID");
    assert.equal(f.calls[2].status, "PAID");
    assert.equal(f.calls[2].actorId, "admin");
    assert.equal(f.calls.length, 3);
  }
});

test("routes enforce guest/customer/admin boundaries, account and origin; stale proof is unavailable", async (t) => {
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  const { default: prisma } = await import("../../lib/prisma.js");
  const { COOKIE_NAME, signToken } = await import("../../lib/token.js");
  const { default: router } = await import("./admin-orders.routes.js");
  const { default: batchRouter } = await import("./admin-batches.routes.js");
  const { errorHandler } = await import("../../middleware/error.js");
  const f = fixture({ method: "BANK_TRANSFER", paymentStatus: "AWAITING_VERIFICATION" });
  for (const [key, value] of Object.entries({
    user: { findUnique: async ({ where }) => ({ id: where.id, role: where.id === "admin" ? "ADMIN" : "CUSTOMER" }) },
    order: f.tx.order,
  })) {
    const original = prisma[key];
    prisma[key] = value;
    t.after(() => { prisma[key] = original; });
  }
  const app = express();
  app.use(express.json(), cookieParser(), router, batchRouter, errorHandler);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const id = "310dc9de-c501-4be8-8067-8f73724d62f3";
  const cookie = (id) => COOKIE_NAME + "=" + signToken({ id });
  const admin = { Cookie: cookie("admin") };
  assert.equal((await fetch(base + "/batches/candidates")).status, 401);
  assert.equal((await fetch(base + "/batches", { headers: { Cookie: cookie("customer") } })).status, 403);
  assert.equal((await fetch(base + "/batches", { method: "POST", headers: admin })).status, 403);
  const headers = { ...admin, "Content-Type": "application/json", "X-Checkout-Account": "admin",
    Origin: process.env.CLIENT_URL || "http://localhost:5173" };
  for (const body of [{ orderIds: [id, id] }, { orderIds: [id, "880f4d52-e49f-456e-b3cc-ce030ba3cb3e"], estimatedCost: 1 }]) {
    assert.equal((await fetch(base + "/batches/quote", { method: "POST", headers, body: JSON.stringify(body) })).status, 400);
  }
  const proof = `/orders/${id}/proof?version=${"0".repeat(64)}`;
  assert.equal((await fetch(base + proof)).status, 401);
  assert.equal((await fetch(base + proof, { headers: { Cookie: cookie("customer") } })).status, 403);
  const staleProof = await fetch(base + proof, { headers: admin });
  assert.equal(staleProof.status, 409);
  assert.equal(staleProof.headers.get("cache-control"), "no-store");
  assert.equal((await fetch(base + "/orders?unsupported=true", { headers: admin })).status, 400);
  assert.equal((await fetch(base + `/orders/${id}/actions`, { method: "POST", headers: admin })).status, 403);
  assert.equal((await fetch(base + `/orders/${id}/actions`, { method: "POST",
    headers: { ...admin, "X-Checkout-Account": "admin", Origin: "https://other.invalid" } })).status, 403);
});
