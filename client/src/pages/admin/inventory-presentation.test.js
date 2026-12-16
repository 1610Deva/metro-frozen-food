import assert from "node:assert/strict";
import test from "node:test";
import { scopedStockTotal, stockAction } from "./inventory-presentation.js";

const branch = { id: "branch-a", isActive: true };
const product = { isActive: true };
const missing = { branchId: branch.id, id: null, quantity: null, status: "NOT_CONFIGURED" };
const zero = { branchId: branch.id, id: "stock-a", quantity: 0, status: "OUT_OF_STOCK" };

test("overview and branch actions distinguish an unconfigured pair from a configured zero", () => {
  assert.equal(stockAction(branch, product, missing), "Atur Stok");
  assert.equal(stockAction(branch, product, zero), "Kelola Stok");
  assert.equal(stockAction(branch, product, { ...zero, quantity: 8, status: "IN_STOCK" }), "Kelola Stok");
});

test("actions are absent for inactive, mismatched or unavailable pairs", () => {
  assert.equal(stockAction({ ...branch, isActive: false }, product, missing), null);
  assert.equal(stockAction(branch, { isActive: false }, zero), null);
  assert.equal(stockAction({ ...branch, id: "branch-b" }, product, missing), null);
  assert.equal(stockAction(branch, product, undefined), null);
});

test("scoped totals distinguish all missing stock from an actual recorded zero", () => {
  assert.equal(scopedStockTotal([]), null);
  assert.equal(scopedStockTotal([missing]), null);
  assert.equal(scopedStockTotal([missing, zero]), 0);
  assert.equal(scopedStockTotal([missing, zero, { quantity: 6 }, { quantity: 3 }]), 9);
});
