import assert from "node:assert/strict";
import test from "node:test";
import { errorHandler } from "../../middleware/error.js";
import { buildShippingQuote } from "./shipping-quote.service.js";
import { validateCheckout } from "./checkout.service.js";
import { checkoutSchema } from "./checkout.validation.js";
import { Prisma } from "@prisma/client";

const branchId = "310dc9de-c501-4be8-8067-8f73724d62f3";
const productId = "880f4d52-e49f-456e-b3cc-ce030ba3cb3e";
const now = new Date("2030-01-01T00:00:00.000Z");
const env = {
  METRO_SHIPPING_DEMO_ENABLED: "true",
  METRO_SHIPPING_DEMO_DIRECT_FEE_IDR: "10000.00",
  METRO_SHIPPING_DEMO_BATCH_FEE_IDR: "8000.00",
};
const pickup = {
  branchId, items: [{ productId, quantity: 2 }],
  fulfillmentMethod: "SELF_PICKUP",
  recipientName: "Pelanggan Sintetis",
  recipientPhone: "081234567890",
};
const direct = {
  ...pickup, fulfillmentMethod: "DIRECT_DELIVERY",
  deliveryAddress: "Alamat sintetis", deliveryArea: "Area sintetis",
};
const batch = { ...direct, fulfillmentMethod: "BATCH_DELIVERY" };
const verified = {
  validationStatus: "VALIDATED",
  branch: { id: branchId, code: "DEMO-TEST", name: "Cabang sintetis", address: "Alamat cabang sintetis" },
  items: [{ productId, productName: "Produk sintetis", quantity: 2, unitPrice: "1200.75", lineSubtotal: "2401.50" }],
  subtotal: "2401.50",
  shippingFee: null,
  total: null,
};

function quote(input, configuration = env, snapshot = verified, calculatedAt = now) {
  return buildShippingQuote(input, { ...snapshot, fulfillmentMethod: input.fulfillmentMethod },
    { env: configuration, now: calculatedAt });
}

test("pickup always quotes zero shipping, even with invalid delivery configuration", () => {
  const { snapshot } = quote(pickup, { METRO_SHIPPING_DEMO_ENABLED: "invalid" });
  assert.equal(snapshot.shippingFee, "0.00");
  assert.equal(snapshot.total, "2401.50");
  assert.equal(snapshot.quote.currency, "IDR");
  assert.equal(snapshot.quote.policySource, "CONFIRMED");
  assert.equal(snapshot.quote.provisional, false);
  assert.equal(snapshot.quote.comparison, null);
});

test("direct and batch customer quotes are exact, separate from operational costs, and disclose demo policy", () => {
  for (const [input, fee, total] of [
    [direct, "10000.00", "12401.50"], [batch, "8000.00", "10401.50"],
  ]) {
    const { snapshot } = quote(input);
    assert.equal(snapshot.shippingFee, fee);
    assert.equal(snapshot.total, total);
    assert.equal(snapshot.quote.policySource, "DEMO");
    assert.equal(snapshot.quote.provisional, input === batch);
    assert.equal(snapshot.quote.calculatedAt, now.toISOString());
    assert.deepEqual(snapshot.quote.comparison, {
      directShippingFee: "10000.00", batchShippingFee: "8000.00", directMinusBatch: "2000.00",
    });
    assert.deepEqual(snapshot.items, verified.items);
    const serialized = JSON.stringify(snapshot);
    for (const field of ["orderId", "batchId", "estimatedCost", "separateEstimatedCost", "costBreakdown", "savings"]) {
      assert.ok(!serialized.includes(`"${field}"`));
    }
    assert.ok(!serialized.includes(pickup.recipientPhone));
  }
});

test("the same tariff and input give the same monetary results despite a new calculation timestamp", () => {
  const { snapshot: first } = quote(batch);
  const { snapshot: second } = quote(batch, env, verified, new Date("2030-01-02T00:00:00.000Z"));
  assert.notEqual(first.quote.calculatedAt, second.quote.calculatedAt);
  assert.equal(first.shippingFee, second.shippingFee);
  assert.equal(first.total, second.total);
  assert.equal(first.quote.policyVersion, second.quote.policyVersion);
});

test("demo delivery fails closed when disabled, incomplete, or misconfigured", () => {
  assert.deepEqual(quote(direct, {}), { unavailable: "DEMO_DISABLED" });
  assert.deepEqual(quote(batch, { ...env, METRO_SHIPPING_DEMO_ENABLED: "false" }), { unavailable: "DEMO_DISABLED" });
  assert.deepEqual(quote(batch, { METRO_SHIPPING_DEMO_ENABLED: "true" }), { unavailable: "MISSING_CONFIGURATION" });
  assert.deepEqual(quote(direct, { ...env, METRO_SHIPPING_DEMO_ENABLED: "TRUE" }), { unavailable: "INVALID_CONFIGURATION" });
  for (const invalid of ["-1", "10.123", "10000000000.00", "Infinity", "1e4"]) {
    assert.deepEqual(quote(direct, { ...env, METRO_SHIPPING_DEMO_DIRECT_FEE_IDR: invalid }),
      { unavailable: "INVALID_CONFIGURATION" });
  }
});

test("fractional rupiah with two digits are preserved and overflow is a business conflict", () => {
  const fractional = { ...env, METRO_SHIPPING_DEMO_DIRECT_FEE_IDR: "0.75" };
  const { snapshot } = quote(direct, fractional);
  assert.equal(snapshot.total, "2402.25");
  assert.notEqual(snapshot.quote.policyVersion, quote(direct).snapshot.quote.policyVersion);
  const { issues } = quote(direct, fractional, { ...verified, subtotal: "9999999999.99" });
  assert.equal(issues[0].code, "AMOUNT_LIMIT");
});

test("compare only when the alternative input and amount are valid, retaining zero or negative differences", () => {
  const { deliveryArea, ...directWithoutArea } = direct;
  assert.equal(quote(directWithoutArea).snapshot.quote.comparison, null, deliveryArea);
  const equal = { ...env, METRO_SHIPPING_DEMO_BATCH_FEE_IDR: "10000" };
  assert.equal(quote(direct, equal).snapshot.quote.comparison.directMinusBatch, "0.00");
  const moreExpensive = { ...env, METRO_SHIPPING_DEMO_BATCH_FEE_IDR: "12000.50" };
  assert.equal(quote(batch, moreExpensive).snapshot.quote.comparison.directMinusBatch, "-2000.50");
  assert.equal(quote(batch, env, { ...verified, subtotal: "9999991999.99" }).snapshot.quote.comparison, null);
});

test("quote inputs use the strict checkout schema and reject client prices, fees and policy versions", () => {
  for (const extra of [{ shippingFee: 0 }, { total: "0.01" }, { policyVersion: "fake" }, { userId: "other" }]) {
    assert.equal(checkoutSchema.safeParse({ ...direct, ...extra }).success, false);
  }
  assert.equal(checkoutSchema.safeParse({ ...direct, items: [{ productId, quantity: 1, unitPrice: 0 }] }).success, false);
});

test("a checkout quote uses one batched read and leaves the stored stock untouched", async () => {
  const product = {
    id: productId, name: "Produk sintetis", isActive: true,
    price: new Prisma.Decimal("1200.75"), stocks: [{ stockQuantity: 2 }],
  };
  const reads = [];
  const db = {
    branch: {
      findFirst({ where }) {
        reads.push("branch");
        assert.deepEqual(where, { id: branchId, isActive: true });
        return verified.branch;
      },
    },
    product: {
      findMany({ where, select }) {
        reads.push("productsWithStock");
        assert.deepEqual(where.id.in, [productId]);
        assert.equal(select.stocks.where.branchId, branchId);
        return [product];
      },
    },
    async $transaction(operations, options) {
      reads.push("transaction");
      assert.equal(options.isolationLevel, "RepeatableRead");
      return operations;
    },
  };
  const { snapshot } = await validateCheckout(direct, db);
  const { snapshot: quoted } = buildShippingQuote(direct, snapshot, { env, now });
  assert.equal(quoted.total, "12401.50");
  assert.deepEqual(reads, ["branch", "productsWithStock", "transaction"]);
  assert.equal(product.stocks[0].stockQuantity, 2);
});

test("Prisma unavailability stays a generic 503 without a shipping policy error", () => {
  const response = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; },
  };
  errorHandler({ errorCode: "P1001", message: "upstream detail" }, {}, response, assert.fail);
  assert.equal(response.statusCode, 503);
  assert.equal(response.body.errors, undefined);
  assert.ok(!response.body.message.includes("upstream detail"));
});
