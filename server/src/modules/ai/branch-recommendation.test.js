import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import app from "../../app.js";
import prisma from "../../lib/prisma.js";
import { COOKIE_NAME, signToken } from "../../lib/token.js";

const point = { latitude: -7.32, longitude: 112.77 };
const item = { product_id: randomUUID(), quantity: 2 };
const input = { ...point, method: "direct_delivery", items: [item] };
const branch = {
  ...point, id: randomUUID(), name: "Cabang Uji", address: "Alamat Uji",
  distance_km: 1.5, duration_min: 5, is_nearest: true, can_fulfill: true,
  in_delivery_range: true, shipping_fee_estimate: 25000, extra_fee: 0, missing_items: [],
};
const nearest = {
  status: "NEAREST_AVAILABLE", recommended: branch, branches: [branch], message: "Tersedia",
  distance_source: "estimasi_garis_lurus", fee_is_dummy: true, requires_confirmation: false,
};

async function setup(t) {
  const settings = { AI_SERVICE_URL: "http://ai.invalid/", INTERNAL_API_KEY: randomUUID(), JWT_SECRET: randomUUID() };
  for (const [name, value] of Object.entries(settings)) {
    const old = process.env[name];
    process.env[name] = value;
    t.after(() => {
      if (old === undefined) delete process.env[name];
      else process.env[name] = old;
    });
  }
  const original = prisma.user;
  prisma.user = { findUnique: async ({ where }) => ({ id: where.id, role: where.id === "admin" ? "ADMIN" : "CUSTOMER" }) };
  t.after(() => { prisma.user = original; });
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port + "/api/ai";
  const id = randomUUID();
  const localFetch = globalThis.fetch;
  const upstream = t.mock.method(globalThis, "fetch", async () => Response.json(nearest));
  function send(body = input, user = id) {
    return localFetch(base + (body ? "/branches/recommend" : "/areas"), {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", Cookie: user ? COOKIE_NAME + "=" + signToken({ id: user }) : "" },
      body: body ? JSON.stringify(body) : undefined,
    });
  }
  return { send, upstream };
}

test("only customers can request recommendations, invalid carts never reach AI", async t => {
  const { send, upstream } = await setup(t);
  assert.equal((await send(input, null)).status, 401);
  assert.equal((await send(input, "admin")).status, 403);
  assert.equal((await send(null, null)).status, 401);
  for (const invalid of [
    { latitude: 91 }, { longitude: null }, { method: "courier" }, { items: [] },
    { items: [item, item] }, { items: [{ ...item, quantity: 1001 }] },
    { items: Array.from({ length: 51 }, () => ({ ...item, product_id: randomUUID() })) },
    { recipientName: "Test" }, { shippingFee: 0 },
  ]) assert.equal((await send({ ...input, ...invalid })).status, 400);
  assert.equal(upstream.mock.callCount(), 0);
});

test("area lookup and four recommendation outcomes preserve the API contract", async t => {
  const { send, upstream } = await setup(t);
  const area = { ...point, name: "Rungkut", is_approximate: true };
  upstream.mock.mockImplementationOnce(async () => Response.json([area]));
  assert.deepEqual(await (await send(null)).json(), { success: true, data: [area] });
  assert.equal(upstream.mock.calls[0].arguments[0], "http://ai.invalid/v1/areas");
  const unavailable = { ...branch, can_fulfill: false, missing_items: [
    { product_id: item.product_id, name: "Produk Uji", requested: 2, available: 1 },
  ] };
  const alternative = { ...branch, id: randomUUID(), is_nearest: false, extra_fee: 2000 };
  for (const data of [
    nearest,
    { ...nearest, status: "ALTERNATIVE_BRANCH", recommended: alternative, requires_confirmation: true,
      branches: [unavailable, alternative] },
    { ...nearest, status: "UNAVAILABLE", recommended: null, branches: [unavailable] },
    { ...nearest, status: "OUT_OF_RANGE", recommended: null, branches: [{ ...branch, in_delivery_range: false }] },
  ]) {
    upstream.mock.mockImplementationOnce(async () => Response.json({ ...data, privateField: "ignored" }));
    const response = await send();
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { success: true, data });
  }
  const [url, options] = upstream.mock.calls[1].arguments;
  assert.equal(url, "http://ai.invalid/v1/branches/recommend");
  assert.deepEqual(JSON.parse(options.body), input);
  assert.ok(options.headers["x-internal-key"] === process.env.INTERNAL_API_KEY);
  assert.equal(options.headers.Cookie, undefined);
});

test("invalid replies, unavailable services and missing configuration fail safely", async t => {
  const { send, upstream } = await setup(t);
  for (const [reply, status] of [
    [Response.json({ ...nearest, recommended: null }), 502],
    [new Response("internal detail"), 502],
    [new Response("internal detail", { status: 422 }), 422],
    [new Response("internal detail", { status: 503 }), 503],
  ]) {
    upstream.mock.mockImplementationOnce(async () => reply);
    const result = await send();
    assert.equal(result.status, status);
    assert.doesNotMatch(await result.text(), /internal detail/);
  }
  delete process.env.INTERNAL_API_KEY;
  assert.equal((await send()).status, 503);
  assert.equal(upstream.mock.callCount(), 4);
});
