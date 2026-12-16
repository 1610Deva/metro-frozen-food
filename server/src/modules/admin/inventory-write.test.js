import assert from "node:assert/strict";
import test from "node:test";
import { maxStock, stockMutationBody } from "./inventory.validation.js";
import { applyStockMovement, recoverStockMovement } from "./inventory-write.service.js";

const pair = { branchId: "11111111-1111-4111-8111-111111111111", productId: "22222222-2222-4222-8222-222222222222" };
const stockId = "33333333-3333-4333-8333-333333333333";
const key = "44444444-4444-4444-8444-444444444444";
const stamp = new Date("2026-12-15T01:00:00.000Z");
const actor = "qa-admin";
const base = { mutationKey: key, operation: "RESTOCK", quantity: 3, reason: "QA restock", expected: null };
const failure = (code) => (error) => error.errors?.code === code;

function fixture(quantity, { failAudit = false, activeBranch = true, activeProduct = true } = {}) {
  const state = {
    stock: quantity == null ? null : { id: stockId, stockQuantity: quantity, updatedAt: stamp },
    movements: new Map(),
  };
  const delegate = (rows) => ({
    findUnique: ({ where }) => rows.get(where.id),
    count: ({ where }) => [...rows.values()].filter((row) => row.branchStock.id === where.branchStockId).length,
  });
  const db = {
    get stockMovement() { return delegate(state.movements); },
    async $transaction(callback, options) {
      assert.equal(options.isolationLevel, "Serializable");
      // Mock rollback by applying changes to a copy and committing only after callback success.
      let stock = state.stock && { ...state.stock };
      const movements = new Map(state.movements);
      const result = await callback({
        branch: { findUnique: () => ({ isActive: activeBranch }) },
        product: { findUnique: () => ({ isActive: activeProduct }) },
        branchStock: {
          findUnique: ({ where }) => { assert.deepEqual(where.branchId_productId, pair); return stock; },
          create({ data }) {
            assert.equal(stock, null);
            assert.deepEqual(data, { ...pair, stockQuantity: data.stockQuantity, updatedById: actor });
            stock = { id: stockId, stockQuantity: data.stockQuantity, updatedAt: stamp };
            return stock;
          },
          updateMany({ where, data }) {
            assert.deepEqual(where, { id: stockId, ...pair, stockQuantity: stock.stockQuantity, updatedAt: stock.updatedAt });
            assert.equal(data.updatedById, actor);
            stock = { ...stock, stockQuantity: data.stockQuantity };
            return { count: 1 };
          },
        },
        stockMovement: {
          ...delegate(movements),
          create({ data }) {
            if (failAudit) throw new Error("injected audit failure");
            assert.equal(data.orderId, null);
            assert.equal(data.changedById, actor);
            assert.equal(data.stockBefore + data.quantityChange, data.stockAfter);
            const row = { ...data, branchStock: { ...pair, id: stockId }, createdAt: stamp };
            movements.set(row.id, row);
            return row;
          },
        },
      });
      state.stock = stock;
      state.movements = movements;
      return result;
    },
  };
  return { state, db };
}

const expected = (quantity, auditVersion = 0) => ({ id: stockId, quantity, updatedAt: stamp.toISOString(), auditVersion });

test("stock write schema rejects forbidden movement fields, invalid quantities and incomplete snapshots", () => {
  assert.equal(stockMutationBody.parse({ ...base, reason: "  QA restock  " }).reason, "QA restock");
  for (const wrong of [
    { reason: " " }, { reason: "x".repeat(501) }, { operation: "SALE" }, { operation: "CANCELLATION" },
    { changedById: actor }, { orderId: key }, { stockBefore: 0 }, { quantity: 0 }, { quantity: -1 },
    { quantity: 0.5 }, { quantity: maxStock + 1 }, { mutationKey: "bad" }, { expected: { id: stockId, quantity: 0 } },
    { operation: "ADJUSTMENT", targetQuantity: 0 },
  ]) assert.equal(stockMutationBody.safeParse({ ...base, ...wrong }).success, false);
});

test("initial restock, configured restock, reduction and both adjustment directions create one audit each", async () => {
  const cases = [
    [null, base, 0, 3, 3],
    [4, { ...base, expected: expected(4) }, 4, 3, 7],
    [4, { ...base, operation: "REDUCTION", expected: expected(4) }, 4, -3, 1],
    [4, { ...base, operation: "ADJUSTMENT", targetQuantity: 8, expected: expected(4) }, 4, 4, 8],
    [4, { ...base, operation: "ADJUSTMENT", targetQuantity: 0, expected: expected(4) }, 4, -4, 0],
  ];
  for (const [quantity, input, before, change, after] of cases) {
    const { state, db } = fixture(quantity);
    const { movement, replayed } = await applyStockMovement(actor, pair, input, db);
    assert.equal(replayed, false);
    assert.deepEqual([movement.stockBefore, movement.quantityChange, movement.stockAfter], [before, change, after]);
    assert.equal(state.stock.stockQuantity, after);
    assert.equal(state.movements.size, 1);
    assert.match(state.movements.get(key).manualIntentHash, /^v1:[a-f0-9]{64}$/);
    assert.equal(Object.hasOwn(movement, "manualIntentHash"), false);
  }
});

test("invalid operations and stale version reject without changing either persisted record", async () => {
  const cases = [
    [null, { operation: "REDUCTION" }, {}, "STOCK_NOT_CONFIGURED"],
    [1, { operation: "REDUCTION", expected: expected(1) }, {}, "INSUFFICIENT_STOCK"],
    [maxStock, { expected: expected(maxStock) }, {}, "STOCK_OVERFLOW"],
    [3, { operation: "ADJUSTMENT", targetQuantity: 3, expected: expected(3) }, {}, "NO_STOCK_CHANGE"],
    [3, { expected: expected(3, 1) }, {}, "STOCK_CHANGED"],
    [3, { expected: expected(3) }, { activeBranch: false }, "INVENTORY_INACTIVE"],
    [3, { expected: expected(3) }, { activeProduct: false }, "INVENTORY_INACTIVE"],
  ];
  for (const [quantity, change, options, code] of cases) {
    const { state, db } = fixture(quantity, options);
    await assert.rejects(applyStockMovement(actor, pair, { ...base, ...change }, db), failure(code));
    assert.equal(state.stock?.stockQuantity ?? null, quantity);
    assert.equal(state.movements.size, 0);
  }
});

test("late audit failure rolls back initial and existing stock mutations in the transaction mock", async () => {
  for (const quantity of [null, 4]) {
    const { state, db } = fixture(quantity, { failAudit: true });
    await assert.rejects(applyStockMovement(actor, pair, { ...base, expected: quantity ? expected(quantity) : null }, db), /injected/);
    assert.equal(state.stock?.stockQuantity ?? null, quantity);
    assert.equal(state.movements.size, 0);
  }
});

test("replay precedes stock and active checks, binds complete intent and protects recovery ownership", async () => {
  const { state, db } = fixture(null);
  const first = await applyStockMovement(actor, pair, base, db);
  const repeated = await applyStockMovement(actor, pair, base, db);
  assert.deepEqual(repeated, { movement: first.movement, replayed: true });
  for (const change of [{ reason: "other reason" }, { expected: expected(0) }, { quantity: 2 }]) {
    await assert.rejects(applyStockMovement(actor, pair, { ...base, ...change }, db), failure("MUTATION_KEY_MISMATCH"));
  }
  await assert.rejects(applyStockMovement("other", pair, base, db), failure("MUTATION_KEY_MISMATCH"));
  await assert.rejects(recoverStockMovement("other", key, db), failure("MOVEMENT_NOT_FOUND"));
  assert.deepEqual(await recoverStockMovement(actor, key, db), { movement: first.movement });
  assert.equal(state.movements.size, 1);
  assert.equal(state.stock.stockQuantity, 3);
  const saleCollision = { ...state.movements.get(key), movementType: "SALE", orderId: key, manualIntentHash: null };
  state.movements.set(key, saleCollision);
  await assert.rejects(applyStockMovement(actor, pair, base, db), failure("MUTATION_KEY_MISMATCH"));
});

test("collision after rollback checks persisted key and timeout keeps the same key recoverable", async () => {
  const { db } = fixture(null);
  const created = await applyStockMovement(actor, pair, base, db);
  const unique = { stockMovement: db.stockMovement, $transaction: () => { throw Object.assign(new Error(), { code: "P2002" }); } };
  assert.deepEqual(await applyStockMovement(actor, pair, base, unique), { ...created, replayed: true });
  const timeout = { stockMovement: db.stockMovement, $transaction: () => { throw Object.assign(new Error(), { code: "P2028" }); } };
  await assert.rejects(applyStockMovement(actor, pair, base, timeout), failure("WRITE_OUTCOME_UNCERTAIN"));
  assert.deepEqual(await recoverStockMovement(actor, key, timeout), { movement: created.movement });
});

test("version-only changes conflict on replay and serialization retries are bounded", async () => {
  const { db, state } = fixture(0);
  const input = { ...base, expected: expected(0) };
  await applyStockMovement(actor, pair, input, db);
  await assert.rejects(applyStockMovement(actor, pair, { ...input, expected: expected(0, 1) }, db), failure("MUTATION_KEY_MISMATCH"));
  let attempts = 0;
  const busy = { $transaction() { attempts += 1; throw Object.assign(new Error(), { code: "P2034" }); } };
  await assert.rejects(applyStockMovement(actor, pair, input, busy), failure("STOCK_CHANGED"));
  assert.equal(attempts, 3);
  assert.equal(state.movements.size, 1);
});
