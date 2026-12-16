import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import cookieParser from "cookie-parser";
import { Prisma } from "@prisma/client";

process.env.DATABASE_URL = "invalid-payment-mocked-database";
process.env.METRO_BANK_MODE = "DISABLED";
process.env.JWT_SECRET = randomBytes(32).toString("hex");
const { default: prisma } = await import("../../lib/prisma.js");
const { COOKIE_NAME, signToken } = await import("../../lib/token.js");
const { default: routes } = await import("./payment.routes.js");
const { paymentOptions, paymentOrder, submitPayment } = await import("./payment.service.js");
const { sanitizeProof, proofLimit } = await import("./payment-proof.js");
const id = "310dc9de-c501-4be8-8067-8f73724d62f3";
const owner = "qa-owner";
const bank = { demo: true };
const transfer = { method: "BANK_TRANSFER", type: "image/png", bytes: Buffer.from("synthetic fixture") };

function fixture(fulfillmentMethod = "SELF_PICKUP") {
  const record = { id, fulfillmentMethod, status: "PENDING", totalAmount: new Prisma.Decimal("123.45"), payment: null };
  let created = 0;
  const order = { findUnique: async ({ where }) => where.id === id && where.customerId === owner ? record : null };
  const tx = { order, payment: { create: async ({ data }) => {
    assert.equal(record.payment, null);
    created++;
    record.payment = data;
    return data;
  } } };
  const db = { order, $transaction: async (run, options) => {
    assert.equal(options.isolationLevel, "Serializable");
    return run(tx);
  } };
  // No stock, order-write or history delegates on either client.
  return { db, record, created: () => created, options: { db, bank, sanitize: async b => b, upload: async () => {} } };
}
test("old order without payment can resume, cash uses the persisted total and no proof", async () => {
  for (const [fulfillment, method] of [["SELF_PICKUP","PAY_AT_STORE"], ["DIRECT_DELIVERY","COD"]]) {
    const f = fixture(fulfillment);
    assert.equal(paymentOptions(await paymentOrder(owner, id, f.db), null).payment, null);
    const first = await submitPayment(owner,id,{ method }, f.options);
    assert.deepEqual(first, { method, status: "PENDING_PAYMENT", amount: "123.45" });
    assert.deepEqual(await submitPayment(owner,id,{ method }, f.options), first);
    assert.equal(f.created(), 1);
    assert.equal(f.record.status, "PENDING");
  }
});
test("transfer requires valid proof and a supported pending order", async () => {
  const f = fixture();
  await assert.rejects(submitPayment(owner,id,{ method: "BANK_TRANSFER" },f.options), { status: 400 });
  await assert.rejects(submitPayment(owner,id,{ method: "COD" },f.options), { status: 400 });
  await assert.rejects(submitPayment("other",id,transfer,f.options), { status: 404 });
  await assert.rejects(submitPayment(owner,id,transfer,{ ...f.options, bank: null }), { status: 503 });
  f.record.status = "CANCELLED";
  await assert.rejects(submitPayment(owner,id,transfer,f.options), { status: 409 });
  assert.equal(f.created(), 0);
});
test("proof decoding rejects spoofed formats, corruption, and oversize input", async () => {
  await assert.rejects(sanitizeProof(Buffer.alloc(proofLimit + 1), "image/png"), { status: 413 });
  await assert.rejects(sanitizeProof(Buffer.from("GIF89a"), "image/gif"), { status: 400 });
  await assert.rejects(sanitizeProof(Buffer.from("corrupt"), "image/jpeg"), { status: 400 });
  const { default: sharp } = await import("sharp");
  const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: "white" } }).png().toBuffer();
  await assert.rejects(sanitizeProof(png, "image/webp"), { status: 400 });
  const f = fixture();
  const receipt = await submitPayment(owner, id, { ...transfer, bytes: png }, { ...f.options, sanitize: sanitizeProof,
    upload: async (key, jpeg) => {
      assert.match(key, /^[\da-f-]+\/[a-f0-9]{64}\.jpg$/);
      assert.equal((await sharp(jpeg).metadata()).format, "jpeg");
    } });
  assert.deepEqual(receipt, { method: "BANK_TRANSFER", amount: "123.45", status: "AWAITING_VERIFICATION" });
  assert.equal(receipt.proofObjectKey, undefined);
});
test("storage failure preserves order, lost database acknowledgement recovers the committed record", async () => {
  const f = fixture();
  await assert.rejects(submitPayment(owner,id,transfer,{ ...f.options, upload: async () => { throw Error("offline"); } }));
  assert.equal(f.created(), 0);
  const run = f.db.$transaction;
  f.db.$transaction = async (...args) => { await run(...args); throw Object.assign(Error(), {code: "P1017"}); };
  await assert.rejects(submitPayment(owner,id,transfer,f.options), { code: "P1017" });
  const recovered = paymentOptions(await paymentOrder(owner,id,f.db), null).payment;
  assert.equal(recovered.status, "AWAITING_VERIFICATION");
  assert.deepEqual(await submitPayment(owner,id,transfer,f.options), recovered);
  await assert.rejects(submitPayment(owner,id,{ method: "PAY_AT_STORE" },f.options), { status: 409 });
  await assert.rejects(submitPayment(owner,id,{ ...transfer, bytes: Buffer.from("replacement") },f.options), { status: 409 });
  assert.equal(f.created(), 1);
});

test("owner can replace a rejected transfer while pending and retry the replacement safely", async () => {
  const f = fixture();
  await submitPayment(owner, id, transfer, f.options);
  f.record.payment = { ...f.record.payment, status: "REJECTED", id: "payment", updatedAt: new Date() };
  assert.equal(paymentOptions(f.record, bank).eligible, true);
  assert.equal(paymentOptions(f.record, bank).cash, null);
  await assert.rejects(submitPayment(owner, id, transfer, f.options), { status: 400 });
  const replacement = { ...transfer, bytes: Buffer.from("corrected synthetic proof") };
  f.db.$transaction = (work) => work({ order: f.db.order, payment: {
    updateMany: async ({ where, data }) => {
      assert.equal(where.proofObjectKey, f.record.payment.proofObjectKey);
      assert.equal(where.status, "REJECTED");
      f.record.payment = { ...f.record.payment, ...data };
      return { count: 1 };
    },
  } });
  const submitted = await submitPayment(owner, id, replacement, f.options);
  assert.equal(submitted.status, "AWAITING_VERIFICATION");
  assert.deepEqual(await submitPayment(owner, id, replacement, f.options), submitted);
  assert.equal(f.created(), 1);
});
test("concurrent unique-key winner is recovered after rollback", async () => {
  const f = fixture();
  f.db.$transaction = async () => {
    f.record.payment = { method: "PAY_AT_STORE", status: "PENDING_PAYMENT",
      amount: f.record.totalAmount, proofObjectKey: null };
    throw Object.assign(Error(), { code: "P2002" });
  };
  const replay = await submitPayment(owner,id,{method:"PAY_AT_STORE"},f.options);
  assert.equal(replay.amount, "123.45");
  assert.equal(f.created(), 0);
});

test("payment HTTP boundary enforces session, account, origin, owner and strict cash input", async t => {
  const users = [{id:owner,role:"CUSTOMER"}, {id:"other",role:"CUSTOMER"}, {id:"staff",role:"ADMIN"}];
  const persisted = fixture();
  for (const [key, delegate] of Object.entries({
    user: {findUnique: ({where}) => users.find(u => u.id === where.id)},
    order: persisted.db.order,
  })) {
    const original = prisma[key];
    t.after(() => { prisma[key] = original; });
    prisma[key] = delegate;
  }
  const app = express();
  app.use(cookieParser(), express.json(), routes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + "/" + id + "/payment";
  function request(user, body, extra = {}, suffix = "") {
    return fetch(url + suffix, { method: body ? "POST" : "GET", headers: {
      ...(user ? {Cookie: COOKIE_NAME + "=" + signToken(user), "X-Checkout-Account": user.id} : {}),
      "Content-Type": "application/json", ...extra }, body: body ? JSON.stringify(body) : undefined });
  }
  assert.equal((await request(null)).status, 401);
  persisted.db.order.findFirst = ({ where }) => {
    assert.equal(where.customerId, owner);
    assert.equal(where.payment, null);
    assert.ok(where.OR.some(method => method.fulfillmentMethod === "BATCH_DELIVERY" &&
      method.requestedSlotEnd.gt instanceof Date));
    return null;
  };
  const unfinished = await fetch(new URL("/unfinished-payment", url), { headers: {
    Cookie: COOKIE_NAME + "=" + signToken(users[0]), "X-Checkout-Account": owner,
  } });
  assert.equal(unfinished.status, 200);
  assert.equal((await unfinished.json()).data.order, null);
  const read = await request(users[0]);
  assert.equal(read.status, 200);
  const pickup = (await read.json()).data;
  assert.equal(pickup.payment, null);
  assert.equal(pickup.eligible, true);
  assert.equal(pickup.cash, "PAY_AT_STORE");
  persisted.record.fulfillmentMethod = "DIRECT_DELIVERY";
  const direct = (await (await request(users[0])).json()).data;
  assert.equal(direct.eligible, true);
  assert.equal(direct.cash, "COD");
  persisted.record.payment = { method: "COD", status: "PENDING_PAYMENT",
    amount: persisted.record.totalAmount, proofObjectKey: null };
  const configured = (await (await request(users[0])).json()).data;
  assert.equal(configured.eligible, false);
  assert.deepEqual(configured.payment, { method: "COD", status: "PENDING_PAYMENT", amount: "123.45" });
  assert.equal(configured.hasProof, false);
  persisted.record.payment = null;
  persisted.record.status = "CANCELLED";
  assert.equal((await (await request(users[0])).json()).data.eligible, false);
  persisted.record.status = "PENDING";
  persisted.record.fulfillmentMethod = "SELF_PICKUP";
  assert.equal(persisted.created(), 0);
  assert.equal((await request(users[2])).status, 403);
  assert.equal((await request(users[1])).status, 404);
  assert.equal((await request(users[1],null,{},"/proof")).status, 404);
  assert.equal((await request(users[0],{method:"PAY_AT_STORE"},{Origin:"https://other.invalid"})).status, 403);
  assert.equal((await request(users[0],{method:"PAY_AT_STORE"},{"X-Checkout-Account":"other"})).status, 403);
  assert.equal((await request(users[0],{method:"PAY_AT_STORE",amount:"1.00",status:"PAID"})).status, 400);
  assert.equal((await request(users[0],{method:"BANK_TRANSFER"})).status, 400);
});
