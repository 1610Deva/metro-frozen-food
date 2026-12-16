import assert from "node:assert/strict";
import test from "node:test";
import { recommendationRequest, recommendedBranch, referencePoint } from "./branch-recommendation.js";
import { checkoutQuoteKey } from "./checkout-quote-state.js";

const items = [{ productId: "p", quantity: 3, unitPrice: 12000 }];
const branches = [{ id: "a" }, { id: "b" }];

test("denying location still allows manual selection without another permission request", async () => {
  let requests = 0;
  const device = { getCurrentPosition(_resolve, reject) { requests++; reject(); } };
  await assert.rejects(referencePoint(null, device), /manual/);
  const manual = { latitude: -7.32, longitude: 112.77 };
  assert.equal(await referencePoint(manual, device), manual);
  assert.equal(requests, 1);
});

test("only coordinates, method, product IDs and quantities are sent to AI", () => {
  for (const method of ["SELF_PICKUP", "DIRECT_DELIVERY", "BATCH_DELIVERY"]) {
    const location = { latitude: -7.32, longitude: 112.77, name: "Area Uji", is_approximate: true };
    assert.deepEqual(recommendationRequest(items, method, location), {
      latitude: -7.32, longitude: 112.77, method: method.toLowerCase(),
      items: [{ product_id: "p", quantity: 3 }],
    });
  }
});

test("use an active branch from the web catalog, reject stale or unrelated IDs", () => {
  assert.equal(recommendedBranch({ branches, recommended: { id: "b" } }, branches), branches[1]);
  assert.equal(recommendedBranch({ branches, recommended: null }, branches), null);
  assert.throws(() => recommendedBranch({ branches, recommended: { id: "old" } }, branches));
  assert.throws(() => recommendedBranch({ branches: [{ id: "dummy" }], recommended: null }, branches));
});

test("changing the selected branch invalidates the reviewed checkout quote", () => {
  const key = branchId => checkoutQuoteKey(1, 0, { cartItems: items, branchId }, "");
  assert.notEqual(key("a"), key("b"));
});
