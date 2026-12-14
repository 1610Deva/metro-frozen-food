import assert from "node:assert/strict";
import test from "node:test";
import { checkoutQuoteKey, isCurrentCheckoutRequest, reviewedQuoteChanged } from "./checkout-quote-state.js";

const cart = {
  branchId: "synthetic-branch",
  cartItems: [{ productId: "synthetic-product", quantity: 2, unitPrice: 1500 }],
};

test("draft changes and checkout/cart context changes invalidate a quote key", () => {
  const initial = checkoutQuoteKey(1, 0, cart, "");
  assert.notEqual(initial, checkoutQuoteKey(2, 0, cart, ""));
  assert.notEqual(initial, checkoutQuoteKey(1, 1, cart, ""));
  assert.notEqual(initial, checkoutQuoteKey(1, 0, cart, "Cart blocked"));
  assert.notEqual(initial, checkoutQuoteKey(1, 0, { ...cart, branchId: "other" }, ""));
  assert.notEqual(initial, checkoutQuoteKey(1, 0, { ...cart, cartItems: [{ ...cart.cartItems[0], quantity: 3 }] }, ""));
  assert.notEqual(initial, checkoutQuoteKey(1, 0, { ...cart, cartItems: [{ ...cart.cartItems[0], unitPrice: 1600 }] }, ""));
});

test("responses from superseded requests or from a logged-out or changed account are discarded", () => {
  const original = { controller: new AbortController(), sessionKey: 1 };
  const replacement = { controller: new AbortController(), sessionKey: 2 };
  assert.equal(isCurrentCheckoutRequest(original, original, (key) => key === 1), true);
  assert.equal(isCurrentCheckoutRequest(replacement, original, (key) => key === 2), false);
  assert.equal(isCurrentCheckoutRequest(original, original, () => false), false);
  original.controller.abort();
  assert.equal(isCurrentCheckoutRequest(original, original, (key) => key === 1), false);
});

test("reviewed amount changes are visible even if some unit price changes cancel out", () => {
  const reviewed = {
    shippingFee: "10.00", subtotal: "50.00", total: "60.00",
    quote: { policyId: "demo", policyVersion: "1", policySource: "DEMO" },
    items: [{ productId: "one", unitPrice: "20.00" }, { productId: "two", unitPrice: "30.00" }],
  };
  assert.equal(reviewedQuoteChanged(reviewed, reviewed), false);
  assert.equal(reviewedQuoteChanged(reviewed, { ...reviewed, shippingFee: "11.00", total: "61.00" }), true);
  assert.equal(reviewedQuoteChanged(reviewed, { ...reviewed, quote: { ...reviewed.quote, policyVersion: "2" } }), true);
  assert.equal(reviewedQuoteChanged(reviewed, {
    ...reviewed, items: [{ productId: "one", unitPrice: "21.00" }, { productId: "two", unitPrice: "29.00" }],
  }), true);
});
