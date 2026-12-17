import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import { createOrder, findOwnedOrder } from "./order.service.js";
import { parseOrderInput } from "./order.validation.js";
import { creationNote, currentQuote } from "./order-intent.js";
import { buildShippingQuote } from "../checkout/shipping-quote.service.js";
import { paymentOptions } from "./payment.service.js";
import { orderWriteOrigin } from "./order.routes.js";
import { authenticate, authorize } from "../../middleware/auth.js";
import { errorHandler } from "../../middleware/error.js";

const branchId = "310dc9de-c501-4be8-8067-8f73724d62f3";
const productId = "880f4d52-e49f-456e-b3cc-ce030ba3cb3e";
const checkoutKey = "69c6acf8-e6db-4a7a-9ae8-15bf8fbdbeab";
const owner = "customer-fixture-a";
const other = "customer-fixture-b";
const branch = { id: branchId, code: "TEST", name: "Cabang sintetis" };
const decimal = (value) => new Prisma.Decimal(value);
const payload = {
  checkoutKey, branchId, items: [{ productId, quantity: 2 }],
  fulfillmentMethod: "SELF_PICKUP", recipientName: "Penerima Uji", recipientPhone: "081234567890",
  acceptedQuote: {
    items: [{ productId, quantity: 2, unitPrice: "1200.75", lineSubtotal: "2401.50" }],
    subtotal: "2401.50", shippingFee: "0.00", total: "2401.50",
    currency: "IDR", policyId: "metro-self-pickup", policyVersion: "1",
  },
};
const parsed = parseOrderInput(payload);

test("strict checkout validation rejects privileged fields, monetary tampering shapes and duplicate lines", () => {
  assert.equal(parsed.input.recipientPhone, "081234567890");
  for (const body of [
    { ...payload, customerId: other }, { ...payload, status: "CONFIRMED" },
    { ...payload, shippingFee: "0.00" }, { ...payload, checkoutKey: "bad" },
    { ...payload, items: [...payload.items, ...payload.items] },
    { ...payload, items: [{ productId, quantity: 0 }] },
    { ...payload, deliveryZone: "claimed verified" },
    { ...payload, acceptedQuote: { ...payload.acceptedQuote, total: "2401.500" } },
    { ...payload, acceptedQuote: { ...payload.acceptedQuote, shippingFee: 0 } },
    { ...payload, acceptedQuote: { ...payload.acceptedQuote, items: [
      ...payload.acceptedQuote.items, ...payload.acceptedQuote.items,
    ] } },
  ]) assert.ok(parseOrderInput(body).fields);
});

test("canonical original intent ignores item order but captures recipient, area and policy changes", () => {
  const second = { productId: checkoutKey, quantity: 1 };
  const two = {
    ...parsed, input: { ...parsed.input, items: [...parsed.input.items, second] },
    acceptedQuote: { ...parsed.acceptedQuote, items: [...parsed.acceptedQuote.items,
      { ...second, unitPrice: "1.00", lineSubtotal: "1.00" }] },
  };
  assert.equal(creationNote(two), creationNote({
    ...two, input: { ...two.input, items: [...two.input.items].reverse() },
    acceptedQuote: { ...two.acceptedQuote, items: [...two.acceptedQuote.items].reverse() },
  }));
  assert.notEqual(creationNote(parsed), creationNote({ ...parsed, input: { ...parsed.input, recipientName: "Nama lain" } }));
  assert.notEqual(creationNote(parsed), creationNote({ ...parsed, input: { ...parsed.input, deliveryArea: "Area lain" } }));
  assert.notEqual(creationNote(parsed), creationNote({
    ...parsed, acceptedQuote: { ...parsed.acceptedQuote, policyVersion: "2" },
  }));
  assert.ok(!creationNote(parsed).includes(payload.recipientPhone));
});

// This fake stages writes and verifies orchestration only. PostgreSQL atomicity is tested separately.
function fixture({ stock = 3, active = true, availableBranch = true, hasInventory = true, failHistory = false,
  failStockUpdate = false, transient = null } = {}) {
  let current = { stock, order: null, movements: [], history: null };
  const trace = [];
  function find(owned, state) {
    const { customerId, checkoutKey: key } = owned.where.customerId_checkoutKey;
    return state.order?.customerId === customerId && state.order?.checkoutKey === key
      ? { ...state.order, statusHistory: [state.history] } : null;
  }
  const db = {
    order: { findUnique: (query) => find(query, current) },
    async $transaction(work, options) {
      assert.equal(options.isolationLevel, "Serializable");
      trace.push("transaction");
      if (transient) {
        const error = transient;
        transient = null;
        throw error;
      }
      const staged = { ...current };
      const tx = {
        branch: { findFirst: () => availableBranch ? branch : null },
        product: { findMany: () => [{ id: productId, name: "Produk sintetis", isActive: active,
          price: decimal("1200.75"), stocks: hasInventory ? [{ id: "stock", stockQuantity: staged.stock }] : [] }] },
        order: {
          findUnique: (query) => find(query, staged),
          create: ({ data }) => {
            trace.push("order");
            staged.order = {
              ...data, id: checkoutKey, branch, createdAt: data.createdAt ?? new Date("2030-01-01"),
              subtotal: decimal(data.subtotal), shippingFee: decimal(data.shippingFee), totalAmount: decimal(data.totalAmount),
              items: data.items.create.map((item) => ({ ...item, unitPrice: decimal(item.unitPrice), subtotal: decimal(item.subtotal) })),
            };
            return staged.order;
          },
        },
        branchStock: { updateMany: ({ where, data }) => {
          trace.push("stock");
          assert.deepEqual(where.stockQuantity, { equals: staged.stock, gte: 2 });
          if (failStockUpdate) return { count: 0 };
          staged.stock -= data.stockQuantity.decrement;
          return { count: 1 };
        } },
        stockMovement: { createMany: ({ data }) => {
          trace.push("sale");
          staged.movements = data;
        } },
        orderStatusHistory: { create: ({ data }) => {
          trace.push("history");
          if (failHistory) throw new Error("simulated audit failure");
          staged.history = data;
        } },
      };
      const result = await work(tx);
      current = staged;
      return result;
    },
  };
  return { db, trace, get state() { return current; } };
}

test("pickup uses authoritative Decimal, writes SALE and PENDING once, and recoveries are owned", async () => {
  const fake = fixture({ transient: { code: "P2034" } });
  const first = await createOrder(owner, parsed, fake);
  assert.equal(first.replayed, false);
  assert.equal(first.order.status, "PENDING");
  assert.equal(first.order.totalAmount, "2401.50");
  assert.equal(first.order.shippingFee, "0.00");
  assert.match(first.order.orderCode, /^MF-[A-F0-9]{24}$/);
  assert.equal(first.order.recipientPhone, undefined);
  assert.deepEqual(fake.trace, ["transaction", "transaction", "order", "stock", "sale", "history"]);
  assert.equal(fake.state.stock, 1);
  assert.deepEqual(fake.state.movements, [{
    branchStockId: "stock", orderId: checkoutKey, changedById: owner, movementType: "SALE",
    quantityChange: -2, stockBefore: 3, stockAfter: 1, reason: "Pesanan dibuat.",
  }]);
  assert.equal(fake.state.history.previousStatus, null);
  assert.equal(fake.state.history.newStatus, "PENDING");
  assert.equal(fake.state.history.changedById, owner);

  assert.deepEqual(await createOrder(owner, parsed, fake), { ...first, replayed: true });
  assert.deepEqual(await findOwnedOrder(owner, checkoutKey, fake.db), first.order);
  assert.equal(await findOwnedOrder(other, checkoutKey, fake.db), null);
  await assert.rejects(createOrder(owner, { ...parsed, input: { ...parsed.input, recipientName: "Berbeda" } }, fake),
    { status: 409, details: { code: "IDEMPOTENCY_MISMATCH" } });
  assert.equal(fake.state.stock, 1);
  assert.equal(fake.trace.filter((name) => name === "sale").length, 1);
});

test("direct freezes current demo fee and does not promote entered area to a verified zone", async () => {
  const fake = fixture();
  const env = { METRO_SHIPPING_DEMO_ENABLED: "true", METRO_KECAMATAN_TUJUAN: '["Area yang belum diverifikasi"]',
    METRO_SHIPPING_DEMO_DIRECT_FEE_IDR: "10000.00", METRO_SHIPPING_DEMO_BATCH_FEE_IDR: "8000.00" };
  const direct = {
    ...parsed, input: { ...parsed.input, fulfillmentMethod: "DIRECT_DELIVERY",
      deliveryAddress: "Alamat sintetis", deliveryArea: "Area yang belum diverifikasi" },
    acceptedQuote: { ...parsed.acceptedQuote, shippingFee: "10000.00", total: "12401.50",
      policyId: "metro-demo-customer-shipping", policyVersion: "1:10000.00:8000.00" },
  };
  const stale = { ...direct, acceptedQuote: { ...direct.acceptedQuote, shippingFee: "8000.00", total: "10401.50" } };
  await assert.rejects(createOrder(owner, stale, { ...fake, env }), (error) =>
    error.status === 409 && error.details.outcome === "REJECTED_NO_ORDER" &&
    error.details.currentQuote.shippingFee === "10000.00");
  const result = await createOrder(owner, direct, { ...fake, env });
  assert.equal(result.order.totalAmount, "12401.50");
  assert.equal(fake.state.order.deliveryZone, undefined);
  assert.equal(fake.state.order.requestedSlotStart, undefined);
  assert.equal(result.order.deliveryAddress, undefined);
});

test("batch requires covered demo district and reviewed slot, then stores it once with demo transfer only", async () => {
  const fake = fixture();
  const env = {
    METRO_KECAMATAN_TUJUAN: '["Rungkut","Gubeng"]',
    METRO_SHIPPING_DEMO_ENABLED: "true", METRO_SHIPPING_DEMO_DIRECT_FEE_IDR: "10000",
    METRO_SHIPPING_DEMO_BATCH_FEE_IDR: "8000", METRO_BATCH_DEMO_ENABLED: "true",
    METRO_BATCH_DEMO_ZONES: JSON.stringify({ [branchId]: ["Rungkut"] }),
    METRO_BANK_MODE: "DEMO", METRO_BANK_NAME: "Uji", METRO_BANK_HOLDER: "Uji", METRO_BANK_ACCOUNT: "00000",
    METRO_PROOF_STORAGE_URL: "https://test.invalid", METRO_PROOF_BUCKET: "test", METRO_PROOF_SERVICE_KEY: "synthetic",
  };
  const input = { ...parsed.input, fulfillmentMethod: "BATCH_DELIVERY", deliveryArea: "Rungkut",
    deliveryAddress: "Alamat sintetis" };
  const quote = (changes = {}, config = env, now) =>
    buildShippingQuote({ ...input, ...changes }, payload.acceptedQuote, { env: config, now }).snapshot;
  assert.equal(quote({ deliveryArea: "Gubeng" }).quote.batchSlot, undefined);
  assert.equal(quote({}, { ...env, NODE_ENV: "production" }).quote.batchSlot, undefined);
  assert.equal(quote({}, { ...env, METRO_BANK_MODE: "LIVE" }).quote.batchSlot, undefined);
  const old = quote({}, env, new Date(Date.now() - 5 * 86400000));
  await assert.rejects(createOrder(owner, { ...parsed, input, acceptedQuote: currentQuote(old) },
    { db: fake.db, env }), error => error.details.code === "QUOTE_CHANGED" && error.details.outcome === "REJECTED_NO_ORDER");
  assert.equal(fake.state.stock, 3);
  const snapshot = quote();
  const request = parseOrderInput({ ...input, checkoutKey, acceptedQuote: currentQuote(snapshot) });
  await createOrder(owner, request, { db: fake.db, env });
  await createOrder(owner, request, { db: fake.db, env });
  assert.equal(fake.state.order.deliveryZone, "Rungkut");
  assert.equal(fake.state.order.requestedSlotStart, snapshot.quote.batchSlot.slotStart);
  assert.equal(fake.state.order.requestedSlotEnd, snapshot.quote.batchSlot.slotEnd);
  assert.equal(fake.state.order.shippingFee.toFixed(2), "8000.00");
  assert.equal(fake.state.movements.length, 1);
  const zones = JSON.parse(env.METRO_BATCH_DEMO_ZONES);
  const order = { ...fake.state.order, requestedSlotStart: new Date(snapshot.quote.batchSlot.slotStart),
    requestedSlotEnd: new Date(snapshot.quote.batchSlot.slotEnd) };
  assert.equal(paymentOptions(order, { demo: true }, zones).cash, null);
  assert.equal(paymentOptions(order, { demo: true }, zones).bank.demo, true);
  const expired = { ...order, requestedSlotStart: new Date(old.quote.batchSlot.slotStart),
    requestedSlotEnd: new Date(old.quote.batchSlot.slotEnd), createdAt: new Date(old.quote.calculatedAt) };
  assert.equal(paymentOptions(expired, { demo: true }, zones).eligible, false);
  assert.equal(paymentOptions(expired, { demo: true }, zones).batchExpired, true);
  assert.equal(paymentOptions(expired, { demo: true }, zones).bank, null);
  assert.equal(paymentOptions({ ...expired, payment: { method: "BANK_TRANSFER", amount: order.totalAmount, status: "REJECTED" } },
    { demo: true }, zones).eligible, false);
  assert.equal(paymentOptions(order, { demo: true }, null).bank, null);
  assert.equal(paymentOptions(order, { demo: false }, zones).bank, null);
});

test("batch policy, missing inventory, insufficient stock and inactive entities cause no writes", async () => {
  for (const [options, method, code] of [
    [{}, "BATCH_DELIVERY", "BATCH_POLICY_UNAVAILABLE"],
    [{ stock: 1 }, "SELF_PICKUP", "INSUFFICIENT_STOCK"],
    [{ active: false }, "SELF_PICKUP", "PRODUCT_UNAVAILABLE"],
    [{ availableBranch: false }, "SELF_PICKUP", "BRANCH_UNAVAILABLE"],
    [{ hasInventory: false }, "SELF_PICKUP", "INVENTORY_MISSING"],
  ]) {
    const fake = fixture(options);
    await assert.rejects(createOrder(owner, {
      ...parsed, input: { ...parsed.input, fulfillmentMethod: method },
    }, fake), (error) => error.status === 409 && error.details.outcome === "REJECTED_NO_ORDER" &&
      (error.details.issues?.[0].code ?? error.details.code) === code);
    assert.deepEqual(fake.trace, ["transaction"]);
    assert.equal(fake.state.order, null);
  }
});

test("conditional update failure and late audit failure reject the transaction callback", async () => {
  const changed = fixture({ failStockUpdate: true });
  await assert.rejects(createOrder(owner, parsed, changed), (error) =>
    error.details.issues[0].code === "STOCK_CHANGED" && error.details.outcome === "REJECTED_NO_ORDER");
  assert.equal(changed.state.order, null);
  const late = fixture({ failHistory: true });
  await assert.rejects(createOrder(owner, parsed, late), /simulated audit failure/);
  assert.deepEqual(late.trace, ["transaction", "order", "stock", "sale", "history"]);
  assert.deepEqual(late.state, { stock: 3, order: null, movements: [], history: null });
});

test("only order-related uniqueness errors retry, and P1001 maps to the shared safe 503", async () => {
  for (const target of ["orders_order_code_key", ["customer_id", "checkout_key"]]) {
    const fake = fixture({ transient: { code: "P2002", meta: { target } } });
    assert.equal((await createOrder(owner, parsed, fake)).replayed, false);
    assert.equal(fake.trace.filter((entry) => entry === "transaction").length, 2);
  }
  const unrelated = fixture({ transient: { code: "P2002", meta: { target: "stock_movements_order_event_key" } } });
  await assert.rejects(createOrder(owner, parsed, unrelated), { code: "P2002" });
  const dbDown = { code: "P1001", message: "sensitive host" };
  await assert.rejects(createOrder(owner, parsed, fixture({ transient: dbDown })), { code: "P1001" });
  const res = response();
  errorHandler(dbDown, {}, res, () => assert.fail());
  assert.equal(res.statusCode, 503);
  assert.ok(!JSON.stringify(res.body).includes(dbDown.message));
});

test("a rejection after a checkout-key collision gives no definitive outcome", async () => {
  const fake = fixture({
    stock: 1,
    transient: { code: "P2002", meta: { target: ["customer_id", "checkout_key"] } },
  });
  await assert.rejects(createOrder(owner, parsed, fake), (error) =>
    error.status === 409 && error.details.code === "CHECKOUT_CONFLICT" && error.details.outcome === undefined);
  assert.deepEqual(fake.trace, ["transaction", "transaction"]);
  assert.equal(fake.state.order, null);
  assert.deepEqual(fake.state.movements, []);
});

function response() {
  return { status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}

test("guest, admin, cross-origin and non-JSON writes are rejected by middleware", async () => {
  const guest = response();
  await authenticate({ cookies: {} }, guest, () => assert.fail());
  assert.equal(guest.statusCode, 401);
  const admin = response();
  authorize("CUSTOMER")({ user: { role: "ADMIN" } }, admin, () => assert.fail());
  assert.equal(admin.statusCode, 403);
  const rejected = response();
  orderWriteOrigin({ get: () => "https://untrusted.invalid", is: () => true }, rejected, () => assert.fail());
  assert.equal(rejected.statusCode, 403);
  const nonJson = response();
  orderWriteOrigin({ get: () => undefined, is: () => false }, nonJson, () => assert.fail());
  assert.equal(nonJson.statusCode, 415);
});
