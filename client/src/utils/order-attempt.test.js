import assert from "node:assert/strict";
import test from "node:test";
import { classifyOrderFailure, clearOrderAttempt, readOrderAttempt, reconcileOrderCart, saveOrderAttempt } from "./order-attempt.js";

const productId = "880f4d52-e49f-456e-b3cc-ce030ba3cb3e";
const attempt = {
  checkoutKey: "69c6acf8-e6db-4a7a-9ae8-15bf8fbdbeab",
  branchId: "310dc9de-c501-4be8-8067-8f73724d62f3",
  quoteDigest: "0".repeat(64), items: [{ productId, quantity: 2 }],
};
const cart = { version: 2, branchId: attempt.branchId, items: attempt.items };

test("refresh recovery metadata is scoped to account and excludes personal data", () => {
  const storage = new Map();
  storage.getItem = (key) => storage.get(key) ?? null;
  storage.setItem = (key, value) => storage.set(key, value);
  storage.removeItem = (key) => storage.delete(key);
  saveOrderAttempt("A", { ...attempt, recipientName: "Secret", deliveryAddress: "Address", recipientPhone: "Phone" }, storage);
  assert.deepEqual(readOrderAttempt("A", storage), { version: 1, ...attempt });
  assert.equal(readOrderAttempt("B", storage), null);
  assert.ok(![...storage.values()][0].includes("Secret"));
  clearOrderAttempt("A", attempt.branchId, storage);
  assert.ok(readOrderAttempt("A", storage));
  clearOrderAttempt("A", attempt.checkoutKey, storage);
  assert.equal(readOrderAttempt("A", storage), null);
});

test("reconciliation is idempotent and preserves changed quantities, new products, and a changed branch", () => {
  const first = reconcileOrderCart(cart, attempt);
  assert.deepEqual(first.cart.items, []);
  assert.equal(first.cart.branchId, null);
  assert.equal(reconcileOrderCart(first.cart, attempt).alreadyReconciled, true);
  const changed = { ...cart, items: [{ productId, quantity: 3 }, { productId: attempt.checkoutKey, quantity: 1 }] };
  assert.deepEqual(reconcileOrderCart(changed, attempt).cart.items, changed.items);
  assert.deepEqual(reconcileOrderCart({ ...cart, branchId: attempt.checkoutKey }, attempt).cart.items, cart.items);
});

const rejection = (code) => ({ status: 409, errors: { code, outcome: "REJECTED_NO_ORDER" } });

test("only verified stock, quote and batch rejections can release a fresh attempt", () => {
  for (const code of ["CHECKOUT_CONFLICT", "QUOTE_CHANGED", "BATCH_POLICY_UNAVAILABLE"]) {
    assert.equal(classifyOrderFailure(rejection(code), false), "definitive-rejection");
    assert.equal(classifyOrderFailure(rejection(code), true), "uncertain");
    assert.equal(classifyOrderFailure({ status: 409, errors: { code } }, false), "uncertain");
  }
  assert.equal(classifyOrderFailure(rejection("UNKNOWN_CONFLICT"), false), "uncertain");
  assert.equal(classifyOrderFailure(rejection("IDEMPOTENCY_MISMATCH"), false), "intent-conflict");
});

test("unknown conflicts and ambiguous submissions preserve the owner's key through recovery", () => {
  for (const status of [0, undefined, 408, 429, 500, 503]) {
    const entries = new Map();
    const storage = {
      getItem: (key) => entries.get(key) ?? null,
      setItem: (key, value) => entries.set(key, value),
      removeItem: (key) => entries.delete(key),
    };
    saveOrderAttempt("A", attempt, storage);
    assert.equal(classifyOrderFailure({ status }, false), "uncertain");
    const responses = [
      [{ status: 404 }, "uncertain"],
      [{ status: 409 }, "uncertain"],
      [rejection("IDEMPOTENCY_MISMATCH"), "intent-conflict"],
      [rejection("QUOTE_CHANGED"), "uncertain"],
    ];
    for (const [error, expected] of responses) {
      const existing = readOrderAttempt("A", storage);
      const outcome = classifyOrderFailure(error, Boolean(existing));
      assert.equal(outcome, expected);
      if (outcome === "definitive-rejection") clearOrderAttempt("A", existing.checkoutKey, storage);
      assert.equal(readOrderAttempt("A", storage).checkoutKey, attempt.checkoutKey);
      assert.equal(readOrderAttempt("B", storage), null);
    }

    const recoveredAttempt = readOrderAttempt("A", storage);
    const first = reconcileOrderCart(cart, recoveredAttempt);
    assert.deepEqual(first.cart.items, []);
    assert.equal(reconcileOrderCart(first.cart, recoveredAttempt).alreadyReconciled, true);
  }
});

test("unclassified 409 preserves a fresh checkout key", () => {
  assert.equal(classifyOrderFailure({ status: 409 }, false), "uncertain");
});
