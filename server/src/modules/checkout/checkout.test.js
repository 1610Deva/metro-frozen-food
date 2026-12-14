import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import { errorHandler } from "../../middleware/error.js";
import { checkoutSchema, formatCheckoutErrors } from "./checkout.validation.js";
import { buildCheckoutSnapshot, validateCheckout } from "./checkout.service.js";

const branchId = "310dc9de-c501-4be8-8067-8f73724d62f3";
const productId = "880f4d52-e49f-456e-b3cc-ce030ba3cb3e";
const pickup = {
  branchId,
  items: [{ productId, quantity: 3 }],
  fulfillmentMethod: "SELF_PICKUP",
  recipientName: "Pelanggan Uji",
  recipientPhone: "081234567890",
};
const direct = { ...pickup, fulfillmentMethod: "DIRECT_DELIVERY", deliveryAddress: "Alamat sintetis untuk pengujian" };
const batch = { ...direct, fulfillmentMethod: "BATCH_DELIVERY", deliveryArea: "Area Uji" };
const branch = { id: branchId, code: "DEMO-TEST", name: "Cabang uji", address: "Alamat sintetis" };
const mockProduct = {
  id: productId, name: "Produk sintetis", isActive: true,
  price: new Prisma.Decimal("1200.75"), stocks: [{ stockQuantity: 3 }],
};

function readOnlyDb(currentBranch, products) {
  const operations = [];
  return {
    branch: {
      findFirst(query) {
        operations.push("branch");
        assert.deepEqual(query.where, { id: branchId, isActive: true });
        return currentBranch;
      },
    },
    product: {
      findMany(query) {
        operations.push("products");
        assert.deepEqual(query.where.id.in, [productId]);
        assert.equal(query.select.stocks.where.branchId, branchId);
        return products;
      },
    },
    $transaction(queries, options) {
      assert.equal(options.isolationLevel, "RepeatableRead");
      assert.deepEqual(operations, ["branch", "products"]);
      return Promise.resolve(queries);
    },
  };
}

test("fulfillment schemas enforce distinct input and preserve phone formatting", () => {
  assert.equal(checkoutSchema.parse(pickup).recipientPhone, "081234567890");
  assert.equal(checkoutSchema.parse({ ...direct, recipientPhone: "+62 81234567890" }).recipientPhone, "+62 81234567890");
  assert.equal(checkoutSchema.parse(batch).deliveryArea, "Area Uji");
  assert.equal(checkoutSchema.safeParse({ ...direct, coordinates: { latitude: -7.25, longitude: 112.75 } }).success, true);
});

test("invalid quantities, IDs, duplicate lines, and privileged fields are rejected", () => {
  const invalid = [
    { ...pickup, branchId: "bad" },
    { ...pickup, fulfillmentMethod: "COURIER" },
    { ...pickup, items: [] },
    { ...pickup, items: [{ productId: "bad", quantity: 1 }] },
    ...[0, -1, 1.5, 2_147_483_648, "1"].map((quantity) => ({ ...pickup, items: [{ productId, quantity }] })),
    { ...pickup, items: [...pickup.items, { productId: productId.toUpperCase(), quantity: 1 }] },
    { ...pickup, items: [{ ...pickup.items[0], unitPrice: 1, stock: 1000 }] },
    { ...pickup, customerId: "another-user", role: "ADMIN", subtotal: 0 },
    { ...pickup, recipientName: "", recipientPhone: 81234567890 },
    { ...pickup, deliveryAddress: "Tidak berlaku untuk pickup" },
    { ...direct, deliveryAddress: " " },
    { ...direct, coordinates: { latitude: 0 } },
    { ...direct, coordinates: { latitude: 91, longitude: 0 } },
    { ...batch, deliveryArea: "" },
    { ...batch, requestedSlotStart: "2030-01-01T00:00:00Z", deliveryZone: "Demo" },
  ];
  for (const input of invalid) {
    const result = checkoutSchema.safeParse(input);
    assert.equal(result.success, false, JSON.stringify(input));
    assert.ok(Object.keys(formatCheckoutErrors(result.error)).length);
  }
});

test("the snapshot uses exact database prices, keeps recipient data private, and handles delivery pricing", async () => {
  for (const input of [pickup, direct, batch]) {
    const { snapshot } = await validateCheckout(input, readOnlyDb(branch, [mockProduct]));
    assert.equal(snapshot.items[0].unitPrice, "1200.75");
    assert.equal(snapshot.items[0].lineSubtotal, "3602.25");
    assert.equal(snapshot.subtotal, "3602.25");
    assert.equal(snapshot.shippingFee, input === pickup ? "0.00" : null);
    assert.equal(snapshot.total, input === pickup ? "3602.25" : null);
    assert.ok(!JSON.stringify(snapshot).includes(pickup.recipientPhone));
    assert.ok(!Object.hasOwn(snapshot, "orderId"));
  }
});

test("inactive or missing inventory, insufficient stock, and amount overflow return structured conflicts", async () => {
  const fixtures = [
    [null, [mockProduct], "BRANCH_UNAVAILABLE"],
    [branch, [], "PRODUCT_UNAVAILABLE"],
    [branch, [{ ...mockProduct, isActive: false }], "PRODUCT_UNAVAILABLE"],
    [branch, [{ ...mockProduct, stocks: [] }], "INVENTORY_MISSING"],
    [branch, [{ ...mockProduct, stocks: [{ stockQuantity: 0 }] }], "INSUFFICIENT_STOCK"],
    [branch, [{ ...mockProduct, price: new Prisma.Decimal("5000000000.00") }], "AMOUNT_LIMIT"],
  ];
  for (const [currentBranch, products, code] of fixtures) {
    const result = await validateCheckout(pickup, readOnlyDb(currentBranch, products));
    assert.equal(result.issues[0].code, code);
    assert.equal(result.snapshot, undefined);
    if (code === "INSUFFICIENT_STOCK") assert.equal(result.issues[0].availableQuantity, 0);
  }
});

test("P1001 remains a safe 503 response without leaking details", () => {
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; },
  };
  errorHandler({ errorCode: "P1001", message: "sensitive upstream details" }, {}, res, assert.fail);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.success, false);
  assert.ok(!JSON.stringify(res.body).includes("upstream"));
});

test("an order subtotal can exceed its column limit even when each line fits", () => {
  const secondId = "c7905a66-61ae-430d-8af5-9a5a43799f2b";
  const expensive = { ...mockProduct, price: new Prisma.Decimal("5000000000.00") };
  const result = buildCheckoutSnapshot({
    ...pickup, items: [{ productId, quantity: 1 }, { productId: secondId, quantity: 1 }],
  }, branch, [expensive, { ...expensive, id: secondId }]);
  assert.equal(result.issues[0].code, "AMOUNT_LIMIT");
  assert.equal(result.snapshot, undefined);
});
