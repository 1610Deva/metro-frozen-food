import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import app from "../../app.js";
import prisma from "../../lib/prisma.js";
import { COOKIE_NAME, signToken } from "../../lib/token.js";

const answer = {
  intent: "info_layanan", answer: "Pilih metode pengiriman.", used_llm: true,
  sources: ["faq:1"], products: [], recipes: [], plan: null,
  suggestions: [], context: {}, handoff: null,
};

async function setup(t) {
  const settings = { AI_SERVICE_URL: "http://ai.invalid", INTERNAL_API_KEY: randomUUID(), JWT_SECRET: randomUUID() };
  for (const [name, value] of Object.entries(settings)) {
    const before = process.env[name];
    process.env[name] = value;
    t.after(() => {
      if (before === undefined) delete process.env[name];
      else process.env[name] = before;
    });
  }
  const product = { id: randomUUID(), name: "Nugget Uji", price: "30000.00" };
  const user = randomUUID();
  const originalUser = prisma.user;
  const originalProduct = prisma.product;
  prisma.user = { findUnique: async ({ where }) => ({ id: where.id, role: where.id === user ? "CUSTOMER" : "ADMIN" }) };
  prisma.product = { findMany: async ({ where }) => where.isActive && where.id?.in.includes(product.id) ? [product] : [] };
  t.after(() => { prisma.user = originalUser; prisma.product = originalProduct; });

  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port + "/api";
  const localFetch = globalThis.fetch;
  const service = { source: "web_api", reply: answer };
  const upstream = t.mock.method(globalThis, "fetch", async url => {
    if (url.endsWith("/health")) return Response.json({ status: "ok", data: service.source });
    return Response.json(service.reply);
  });
  const send = (body, id = user) => localFetch(base + "/ai/chat", {
    method: "POST", body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", Cookie: id ? COOKIE_NAME + "=" + signToken({ id }) : "" },
  });
  return { send, service, upstream, product, snapshot: base + "/internal/catalog/snapshot", localFetch };
}

test("chat rejects guests, admin, invalid payloads and excessive requests", async t => {
  const { send, upstream } = await setup(t);
  const valid = { message: "Cara pesan?" };
  assert.equal((await send(valid, null)).status, 401);
  assert.equal((await send(valid, randomUUID())).status, 403);
  const invalid = [{ message: "  " }, { message: "x".repeat(501) }, { context: { budget: -1 } },
    { context: { userId: "x" } }, { latitude: -7 }, { branch_id: "bad" }, { userId: "x" }];
  for (const body of invalid) assert.equal((await send({ ...valid, ...body })).status, 400);
  assert.equal(upstream.mock.callCount(), 0);
  for (let i = invalid.length; i < 10; i++) assert.equal((await send(valid)).status, 200);
  assert.equal((await send(valid)).status, 429);
});

test("chat preserves context, uses active product IDs and exposes the actual reply source", async t => {
  const { send, service, upstream, product } = await setup(t);
  const response = await send({ message: "Cara pesan?" });
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal((await response.json()).data.used_llm, true);
  const context = { budget: 50000, days: 3, awaiting: "budget" };
  const body = { message: "Kalau dua orang?", branch_id: randomUUID(), context };
  service.reply = { ...answer, used_llm: false, intent: "rekomendasi_budget", sources: [],
    products: [product.id], context: { ...context, people: 2 }, hidden: "omit",
    plan: { budget: 50000, target_portions: 12, options: [{ items: [{ product_id: product.id, quantity: 1 }],
      total: 30000, remaining: 20000, portions: 4, covers_target: false }] } };
  const { data } = await (await send(body)).json();
  assert.deepEqual(data.productCards, [product]);
  assert.equal(data.context.people, 2);
  assert.equal(data.used_llm, false);
  assert.equal(data.hidden, undefined);
  const [url, options] = upstream.mock.calls.at(-1).arguments;
  assert.equal(url, "http://ai.invalid/v1/assistant/chat");
  assert.deepEqual(JSON.parse(options.body), body);
  assert.ok(options.headers["x-internal-key"] === process.env.INTERNAL_API_KEY);
  assert.equal(options.headers.Cookie, undefined);
  service.reply = { ...answer, products: [randomUUID()] };
  assert.equal((await send(body)).status, 409);
});

test("chat rejects a dummy catalog, upstream failure and untrusted handoff links", async t => {
  const { send, service, upstream } = await setup(t);
  const body = { message: "Hubungi pemilik toko" };
  service.source = "dummy";
  assert.equal((await send(body)).status, 503);
  assert.equal(upstream.mock.callCount(), 1);
  service.source = "backend";
  const handoff = { type: "whatsapp", reason: "minta_manusia", url: "https://wa.me.invalid/123456789" };
  service.reply = { ...answer, handoff };
  assert.equal((await send(body)).status, 502);
  handoff.url = "https://wa.me/620000000000?text=Halo%20Metro";
  assert.equal((await (await send(body)).json()).data.handoff.url, handoff.url);
  upstream.mock.mockImplementationOnce(async () => { throw new Error("internal detail"); });
  const offline = await send(body);
  assert.equal(offline.status, 503);
  assert.doesNotMatch(await offline.text(), /internal detail/);
});

test("internal catalog requires a configured, matching server key", async t => {
  const { localFetch, snapshot } = await setup(t);
  assert.equal((await localFetch(snapshot)).status, 401);
  assert.equal((await localFetch(snapshot, { headers: { "x-internal-key": randomUUID() } })).status, 401);
  delete process.env.INTERNAL_API_KEY;
  assert.equal((await localFetch(snapshot)).status, 401);
});

test("the internal catalog returns only catalog data in the FastAPI format", async t => {
  const { localFetch, snapshot, product } = await setup(t);
  const original = prisma.$transaction;
  prisma.$transaction = async (_queries, options) => {
    assert.equal(options.isolationLevel, "RepeatableRead");
    return [[{ id: "c", name: "Produk" }], [{ ...product, categoryId: "c", weightGram: 500, lowStockThreshold: 10 }],
      [{ id: "b" }], [{ branchId: "b", productId: product.id, stockQuantity: 7 }]];
  };
  t.after(() => { prisma.$transaction = original; });
  const response = await localFetch(snapshot, { headers: { "x-internal-key": process.env.INTERNAL_API_KEY } });
  assert.equal(response.headers.get("cache-control"), "no-store");
  const data = await response.json();
  assert.deepEqual(Object.keys(data).sort(), ["branch_stock", "branches", "categories", "products"]);
  assert.equal(data.products[0].category_id, "c");
  assert.equal(data.products[0].weight_gram, 500);
  assert.deepEqual(data.branch_stock, [{ branch_id: "b", product_id: product.id, stock_quantity: 7 }]);
});
