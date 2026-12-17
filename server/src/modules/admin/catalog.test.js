import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import cookieParser from "cookie-parser";
import express from "express";
import { Prisma } from "@prisma/client";

// Mock delegates only. Never connect to a configured database in this suite.
process.env.DATABASE_URL = "invalid-objective-19-mocked-database";
process.env.JWT_SECRET = randomBytes(32).toString("hex");
const { default: prisma } = await import("../../lib/prisma.js");
const { signToken, COOKIE_NAME } = await import("../../lib/token.js");
const { errorHandler } = await import("../../middleware/error.js");
const { default: routes } = await import("./catalog.routes.js");
const { catalogSchemas, categoryDeletion, patchSchema } = await import("./catalog.validation.js");
const { listCatalog, previewCategoryDeletion, writeCatalog } = await import("./catalog.service.js");
const { UNCATEGORIZED_ID, UNCATEGORIZED_NAME } = await import("../categories/system-category.js");
const { checkoutReads, buildCheckoutSnapshot } = await import("../checkout/checkout.service.js");

const id = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";
const actor = "qa-admin";
const product = { sku: "QA-1", name: "Produk QA", price: "9999999999.99", categoryId };
const branch = { code: "QA-1", name: "Cabang QA", address: "Alamat sintetis", latitude: "-7.1234567", longitude: "112.0000001" };
const mockDb = (tx, isolationLevel = "Serializable") => ({
  $transaction: (fn, options) => { assert.equal(options.isolationLevel, isolationLevel); return fn(tx); },
});
const failure = (status, code) => (error) => error.status === status && error.errors.code === code;

test("strict validation, database bounds, exact decimal strings, optional metadata and safe URLs", () => {
  const create = catalogSchemas.products.create;
  assert.equal(create.parse({ ...product, sku: " QA-1 ", imageUrl: "/images/qa.png" }).sku, "QA-1");
  for (const bad of [
    { price: 1.25 }, { price: "10000000000.00" }, { price: "-1" }, { price: "10.123" },
    { categoryId: "fake" }, { weightGram: 0 }, { cartonQty: 2147483648 }, { lowStockThreshold: -1 },
    { pricePostedAt: "2026-02-30" }, { imageUrl: "javascript:alert(1)" }, { imageUrl: "//example.test/image" },
    { updatedById: "other" }, { stockQuantity: 4 }, { status: "PAID" },
  ]) assert.equal(create.safeParse({ ...product, ...bad }).success, false);
  assert.equal(catalogSchemas.branches.create.parse(branch).latitude, "-7.1234567");
  for (const value of ["90.0000001", "7.12345678", "1e-2", "-91"]) {
    assert.equal(catalogSchemas.branches.create.safeParse({ ...branch, latitude: value }).success, false);
  }
  const patch = patchSchema(create);
  assert.equal(patch.safeParse({}).success, false);
  assert.deepEqual(patch.parse({ brand: null }), { brand: null });
  assert.equal(catalogSchemas.categories.create.safeParse({ name: "QA", isActive: true }).success, false);
  assert.equal(catalogSchemas.products.query.safeParse({ limit: "61" }).success, false);
  assert.equal(catalogSchemas.products.query.parse({ categoryId: "uncategorized" }).categoryId, "uncategorized");
  assert.equal(categoryDeletion.safeParse({ productCount: 0 }).success, false);
});

test("product list pages and filters independently from global active counts", async () => {
  const row = { ...product, id, isActive: false, price: new Prisma.Decimal(product.price), pricePostedAt: null };
  const query = catalogSchemas.products.query.parse({ status: "inactive", search: "QA_%", categoryId, page: "2", limit: "3", sort: "price_asc" });
  const output = await listCatalog("products", query, mockDb({ product: {
    count: ({ where }) => { assert.equal(where.isActive, false); return 4; },
    findMany: ({ where, skip, take, orderBy }) => {
      assert.equal(where.categoryId, categoryId);
      assert.deepEqual(where.OR[1], { sku: { contains: "QA\\_\\%", mode: "insensitive" } });
      assert.equal(skip, 3);
      assert.equal(take, 3);
      assert.deepEqual(orderBy, [{ price: "asc" }, { id: "asc" }]);
      return [row];
    },
    groupBy: () => [{ isActive: true, _count: { _all: 7 } }, { isActive: false, _count: { _all: 5 } }],
  } }, "RepeatableRead"));
  assert.deepEqual(output.meta, { page: 2, limit: 3, total: 4, totalPages: 2 });
  assert.deepEqual(output.summary, { total: 12, active: 7, inactive: 5 });
  assert.equal(output.items[0].price, product.price);
});

test("product writes bind actor, preserve omitted metadata and do not touch stock/order delegates", async () => {
  const row = { id, ...product, price: new Prisma.Decimal(product.price), aliases: ["legacy"] };
  const out = await writeCatalog("products", { method: "POST", input: product, actor }, mockDb({
    category: { findUnique: ({ where }) => { assert.equal(where.id, categoryId); return { id: categoryId }; } },
    product: { create: ({ data }) => {
      assert.equal(data.price.toFixed(2), product.price);
      assert.equal(data.updatedById, actor);
      assert.equal(data.stocks, undefined);
      return row;
    } },
  }));
  assert.equal(out.price, product.price);
  const inactive = await writeCatalog("products", { method: "PATCH", id, actor, input: { isActive: false } }, mockDb({
    product: { update: ({ data }) => {
      assert.deepEqual(data, { isActive: false, updatedById: actor });
      return { ...row, isActive: false };
    } },
  }));
  assert.deepEqual(inactive.aliases, ["legacy"]);
  assert.equal(inactive.isActive, false);
  await assert.rejects(writeCatalog("products", { method: "POST", input: product, actor }, mockDb({
    category: { findUnique: () => null },
  })), failure(409, "CATEGORY_UNAVAILABLE"));
});

test("category creation and rename reserve the system name and ID", async () => {
  const row = { id, name: "Kategori QA", _count: { products: 2 } };
  const db = mockDb({ category: {
    create: ({ data }) => ({ ...row, ...data, _count: { products: 0 } }),
    update: ({ data }) => ({ ...row, ...data }),
    findUnique: () => row,
  } });
  assert.equal((await writeCatalog("categories", { method: "POST", input: { name: row.name } }, db)).productCount, 0);
  assert.equal((await writeCatalog("categories", { method: "PATCH", id, input: { name: "Nama baru" } }, db)).name, "Nama baru");
  await assert.rejects(writeCatalog("categories", { method: "POST", input: { name: UNCATEGORIZED_NAME.toUpperCase() } }, db),
    failure(409, "SYSTEM_CATEGORY_NAME_RESERVED"));
  await assert.rejects(writeCatalog("categories", { method: "PATCH", id: UNCATEGORIZED_ID, input: { name: "Other" } }, db),
    failure(409, "SYSTEM_CATEGORY_PROTECTED"));
  await assert.rejects(writeCatalog("categories", { method: "DELETE", id: UNCATEGORIZED_ID }, db),
    failure(409, "SYSTEM_CATEGORY_PROTECTED"));
  await assert.rejects(writeCatalog("products", { method: "POST", input: { ...product, categoryId: UNCATEGORIZED_ID } }, db),
    failure(409, "CATEGORY_UNAVAILABLE"));
});

test("confirmed category deletion moves every product, detects same-size membership changes and handles name collision", async () => {
  const category = { id: categoryId, name: "Kategori QA" };
  const calls = [];
  let products = [{ id, isActive: true }, { id: "inactive", isActive: false }];
  let conflict = false;
  let system = false;
  const tx = {
    category: {
      findUnique: ({ where }) => where.id === categoryId ? category : system ? { name: UNCATEGORIZED_NAME } : null,
      findFirst: ({ where }) => {
        assert.deepEqual(where.name, { equals: UNCATEGORIZED_NAME, mode: "insensitive" });
        return conflict ? { id: "merchant-category" } : null;
      },
      create: ({ data }) => { assert.deepEqual(data, { id: UNCATEGORIZED_ID, name: UNCATEGORIZED_NAME }); calls.push("create"); },
      delete: ({ where }) => { assert.deepEqual(where, { id: categoryId }); calls.push("delete"); },
    },
    product: {
      findMany: ({ where, orderBy }) => {
        assert.deepEqual(where, { categoryId });
        assert.deepEqual(orderBy, { id: "asc" });
        return products;
      },
      updateMany: ({ where, data }) => {
        assert.deepEqual(where, { categoryId });
        assert.deepEqual(data, { categoryId: UNCATEGORIZED_ID });
        calls.push("move");
        return { count: products.length };
      },
    },
  };
  const preview = () => previewCategoryDeletion(categoryId, mockDb(tx, "RepeatableRead"));
  const remove = (version) => writeCatalog("categories",
    { method: "DELETE", id: categoryId, input: { version } }, mockDb(tx));
  const first = await preview();
  assert.equal(first.productCount, 2);
  products = [products[0], { id: "different", isActive: false }];
  await assert.rejects(remove(first.version), failure(409, "CATEGORY_DELETE_CHANGED"));
  const current = await preview();
  conflict = true;
  await assert.rejects(remove(current.version), failure(409, "SYSTEM_CATEGORY_CONFLICT"));
  assert.deepEqual(calls, []);
  conflict = false;
  assert.deepEqual(await remove(current.version), { id: categoryId, reassignedProductCount: 2 });
  assert.deepEqual(calls.splice(0), ["create", "move", "delete"]);
  system = true;
  assert.equal((await remove(current.version)).reassignedProductCount, 2);
  assert.deepEqual(calls.splice(0), ["move", "delete"]);
  products = [];
  assert.deepEqual(await remove((await preview()).version), { id: categoryId, reassignedProductCount: 0 });
  assert.deepEqual(calls, ["delete"]);
});

test("branch activation, deactivation and unused deletion under Serializable isolation", async () => {
  const row = { ...branch, id, latitude: new Prisma.Decimal(branch.latitude), longitude: new Prisma.Decimal(branch.longitude),
    _count: { stocks: 0, orders: 0, deliveryBatches: 0 } };
  let openOrder = false;
  let openBatch = false;
  const db = mockDb({
    branch: { findUnique: () => row, create: ({ data }) => { assert.equal(data.longitude, branch.longitude); return row; },
      update: ({ data }) => ({ ...row, ...data }), delete: ({ where }) => where },
    order: { findFirst: ({ where }) => {
      assert.deepEqual(where, { branchId: id, status: { notIn: ["COMPLETED", "CANCELLED", "REJECTED"] } });
      return openOrder ? { id } : null;
    } },
    deliveryBatch: { findFirst: ({ where }) => {
      assert.deepEqual(where, { branchId: id, status: { notIn: ["COMPLETED", "CANCELLED"] } });
      return openBatch ? { id } : null;
    } },
  });
  assert.equal((await writeCatalog("branches", { method: "POST", input: branch }, db)).latitude, branch.latitude);
  const toggle = (isActive) => writeCatalog("branches", { method: "PATCH", id, input: { isActive } }, db);
  assert.equal((await toggle(true)).isActive, true);
  openOrder = true;
  await assert.rejects(toggle(false), failure(409, "BRANCH_HAS_OPEN_WORK"));
  openOrder = false;
  openBatch = true;
  await assert.rejects(toggle(false), failure(409, "BRANCH_HAS_OPEN_WORK"));
  openBatch = false;
  assert.equal((await toggle(false)).isActive, false);
  for (const dependency of ["stocks", "orders", "deliveryBatches"]) {
    row._count[dependency] = 1;
    await assert.rejects(writeCatalog("branches", { method: "DELETE", id }, db), failure(409, "RESOURCE_IN_USE"));
    row._count[dependency] = 0;
  }
  assert.deepEqual(await writeCatalog("branches", { method: "DELETE", id }, db), { id });
});

test("database uniqueness, FK races and concurrent updates become safe conflicts", async () => {
  const failDb = (code) => ({ $transaction: async () => { throw Object.assign(new Error("private DB details"), { code }); } });
  for (const resource of ["products", "categories", "branches"]) {
    await assert.rejects(writeCatalog(resource, { method: "POST", input: {} }, failDb("P2002")), failure(409, "DUPLICATE"));
  }
  await assert.rejects(writeCatalog("categories", { method: "DELETE", id }, failDb("P2003")), failure(409, "CATEGORY_DELETE_CHANGED"));
  await assert.rejects(writeCatalog("branches", { method: "DELETE", id }, failDb("P2003")), failure(409, "RESOURCE_IN_USE"));
  await assert.rejects(writeCatalog("branches", { method: "PATCH", id }, failDb("P2034")), failure(409, "CONCURRENT_CHANGE"));
});

test("checkout reads reject inactive resources and missing inventory", () => {
  const input = { branchId: id, items: [{ productId: id, quantity: 1 }], fulfillmentMethod: "SELF_PICKUP" };
  const [inactiveBranch, products] = checkoutReads(input, {
    branch: { findFirst: ({ where }) => { assert.deepEqual(where, { id, isActive: true }); return null; } },
    product: { findMany: ({ select }) => { assert.equal(select.isActive, true); return [{ id, isActive: false, stocks: [] }]; } },
  });
  assert.equal(buildCheckoutSnapshot(input, inactiveBranch, products).issues[0].code, "BRANCH_UNAVAILABLE");
  assert.equal(buildCheckoutSnapshot(input, { id }, products).issues[0].code, "PRODUCT_UNAVAILABLE");
  assert.equal(buildCheckoutSnapshot(input, { id }, [{ ...products[0], isActive: true }]).issues[0].code, "INVENTORY_MISSING");
});

test("HTTP requests enforce admin role, exact origin and account, input validation and no-store before writes", async (t) => {
  const admin = { id: actor, role: "ADMIN" };
  const customer = { id: "qa-customer", role: "CUSTOMER" };
  const origin = process.env.CLIENT_URL || "http://localhost:5173";
  let transactions = 0;
  const replacements = {
    user: { findUnique: ({ where }) => [admin, customer].find((user) => user.id === where.id) },
    $transaction: async () => { transactions += 1; throw Object.assign(new Error("mock DB"), { code: "P1001" }); },
  };
  for (const [key, value] of Object.entries(replacements)) {
    const original = prisma[key];
    prisma[key] = value;
    t.after(() => { prisma[key] = original; });
  }
  const app = express();
  app.use(express.json(), cookieParser());
  app.use("/api/admin", routes);
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + "/api/admin/products";
  const post = (user, headers = {}, body = product) => fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json",
      ...(user && { Cookie: COOKIE_NAME + "=" + signToken(user) }), ...headers },
    body: JSON.stringify(body),
  });
  const goodHeaders = { Origin: origin, "X-Checkout-Account": actor };
  const categoryUrl = url.replace(/products$/, "categories/" + categoryId);
  const remove = (user, body = { version: "a".repeat(64) }) => fetch(categoryUrl, {
    method: "DELETE", headers: { ...goodHeaders, "Content-Type": "application/json",
      ...(user && { Cookie: COOKIE_NAME + "=" + signToken(user), "X-Checkout-Account": user.id }) },
    body: JSON.stringify(body),
  });
  assert.equal((await remove(null)).status, 401);
  assert.equal((await remove(customer)).status, 403);
  assert.equal((await remove(admin, {})).status, 400);
  for (const [response, status] of [
    [await post(null), 401], [await post(customer), 403], [await post(admin, { Origin: origin }), 403],
    [await post(admin, { "X-Checkout-Account": actor }), 403],
    [await post(admin, { ...goodHeaders, Origin: "https://invalid.example" }), 403],
    [await post(admin, { ...goodHeaders, "X-Checkout-Account": customer.id }), 403],
    [await post(admin, goodHeaders, { ...product, createdAt: "2026-12-14" }), 400],
  ]) {
    assert.equal(response.status, status);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal((await response.json()).success, false);
  }
  assert.equal(transactions, 0);
  const response = await post(admin, goodHeaders);
  assert.equal(response.status, 503);
  assert.equal(transactions, 1);
  assert.doesNotMatch((await response.json()).message, /mock DB/);
});
