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

// Transactional stub for HTTP contract tests. PostgreSQL isolation is covered by the QA procedure.
function historyStub() {
  let state = { sessions: [], messages: [] };
  const failure = { assistantWrite: false };
  const db = data => {
    const sessions = data.sessions;
    const messages = data.messages;
    const related = row => sessions.find(session => session.id === row.sessionId);
    const selectMessages = ({ where, orderBy, take }) => {
      const found = messages.filter(row =>
        (!where.role || row.role === where.role) &&
        (!where.sessionId || row.sessionId === where.sessionId) &&
        (!where.session || related(row)?.userId === where.session.userId) &&
        (!where.createdAt || row.createdAt < where.createdAt.lt) &&
        (!where.id || (typeof where.id === "string" ? row.id === where.id : where.id.in.includes(row.id))));
      if (orderBy) found.sort((a, b) => (a.createdAt - b.createdAt) * (orderBy[0].createdAt === "desc" ? -1 : 1));
      return found.slice(0, take ?? found.length).map(row => ({ ...row, session: related(row) }));
    };
    return {
      aiChatSession: {
        findFirst: async ({ where }) => sessions.find(s => s.id === where.id && s.userId === where.userId) ?? null,
        findMany: async ({ where, skip, take }) => sessions.filter(s => s.userId === where.userId)
          .sort((a, b) => b.updatedAt - a.updatedAt).slice(skip, skip + take)
          .map(s => ({ ...s, messages: selectMessages({ where: { sessionId: s.id, role: "USER" }, take: 1 }) })),
        create: async ({ data: input }) => {
          const session = { ...input, id: randomUUID() };
          sessions.push(session);
          return session;
        },
        updateMany: async ({ where, data: input }) => {
          const session = sessions.find(s => s.id === where.id && s.userId === where.userId &&
            s.updatedAt.getTime() === where.updatedAt.getTime());
          if (session) Object.assign(session, input);
          return { count: Number(Boolean(session)) };
        },
      },
      aiChatMessage: {
        findFirst: async args => selectMessages({ ...args, take: 1 })[0] ?? null,
        findMany: async args => selectMessages(args),
        create: async ({ data: input }) => {
          if (input.role === "ASSISTANT" && failure.assistantWrite) throw new Error("simulated write failure");
          messages.push(input);
          return input;
        },
      },
    };
  };
  return {
    failure,
    transaction: async (callback, { isolationLevel }) => {
      assert.ok(["Serializable", "RepeatableRead"].includes(isolationLevel));
      const snapshot = structuredClone(state);
      const result = await callback(db(snapshot));
      if (isolationLevel === "Serializable") state = snapshot;
      return result;
    },
  };
}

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
  const other = randomUUID();
  const originalUser = prisma.user;
  const originalProduct = prisma.product;
  const originalTransaction = prisma.$transaction;
  const history = historyStub();
  prisma.$transaction = history.transaction;
  prisma.user = { findUnique: async ({ where }) => ({ id: where.id, role: [user, other].includes(where.id) ? "CUSTOMER" : "ADMIN" }) };
  prisma.product = { findMany: async ({ where }) => where.isActive && where.id?.in.includes(product.id) ? [product] : [] };
  t.after(() => { prisma.user = originalUser; prisma.product = originalProduct; prisma.$transaction = originalTransaction; });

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
  const headers = id => ({ "Content-Type": "application/json",
    "X-Checkout-Account": id ?? "", Cookie: id ? COOKIE_NAME + "=" + signToken({ id }) : "" });
  const send = (body, id = user, extraHeaders = {}) => localFetch(base + "/ai/chat", {
    method: "POST", body: JSON.stringify({ requestId: randomUUID(), ...body }),
    headers: { ...headers(id), ...extraHeaders },
  });
  const read = (path, id = user) => localFetch(base + "/ai/chat/" + path, { headers: headers(id) });
  return { send, read, other, history, service, upstream, product, snapshot: base + "/internal/catalog/snapshot", localFetch };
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
  const context = { budget: 50000, days: 3, awaiting: "budget" };
  service.reply = { ...answer, context };
  const response = await send({ message: "Cara pesan?" });
  assert.equal(response.headers.get("cache-control"), "no-store");
  const first = (await response.json()).data;
  assert.equal(first.used_llm, true);
  const body = { message: "Kalau dua orang?", branch_id: randomUUID(),
    sessionId: first.sessionId, expectedVersion: first.version };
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
  assert.deepEqual(JSON.parse(options.body), { message: body.message, branch_id: body.branch_id, context });
  assert.ok(options.headers["x-internal-key"] === process.env.INTERNAL_API_KEY);
  assert.equal(options.headers.Cookie, undefined);
  service.reply = { ...answer, products: [randomUUID()] };
  assert.equal((await send({ message: body.message, branch_id: body.branch_id })).status, 409);
});

test("owned history reloads, deduplicates replays and rejects stale writes", async t => {
  const { send, read, other, upstream } = await setup(t);
  const body = { requestId: randomUUID(), message: "Pertanyaan pertama" };
  assert.equal((await send(body, undefined, { Origin: "https://other.invalid" })).status, 403);
  assert.equal((await send(body, undefined, { "X-Checkout-Account": other })).status, 403);
  const first = (await (await send(body)).json()).data;
  const sessionPath = "sessions/" + first.sessionId;
  const after = upstream.mock.callCount();
  assert.deepEqual((await (await send(body)).json()).data, first);
  assert.equal(upstream.mock.callCount(), after);
  assert.equal((await send({ ...body, message: "Isi berbeda" })).status, 409);
  const loaded = await read(sessionPath);
  assert.equal(loaded.headers.get("cache-control"), "no-store");
  assert.equal((await loaded.json()).data.turns[0].data.answer, first.answer);
  assert.equal((await read(sessionPath, other)).status, 404);
  assert.equal((await read("sessions", null)).status, 401);
  assert.equal((await read("sessions", randomUUID())).status, 403);
  assert.equal((await read("exchanges/" + body.requestId, other)).status, 404);
  assert.equal((await send({ ...body, requestId: randomUUID(), sessionId: first.sessionId,
    expectedVersion: first.version }, other)).status, 404);
  assert.equal((await read("exchanges/" + body.requestId)).status, 200);
  const next = { message: "Lanjut?", sessionId: first.sessionId, expectedVersion: first.version };
  assert.equal((await send(next)).status, 200);
  assert.equal((await send(next)).status, 409);
  assert.equal((await send({ message: "Percakapan lain" })).status, 200);
  assert.equal((await (await read("sessions")).json()).data.sessions.length, 2);
  assert.equal((await (await read(sessionPath)).json()).data.turns.length, 2);
});

test("AI outage and failed second message write leave no session or recoverable exchange", async t => {
  const { send, read, service, history } = await setup(t);
  const body = { message: "Bisa bantu?", requestId: randomUUID() };
  service.source = "dummy";
  assert.equal((await send(body)).status, 503);
  assert.equal((await (await read("sessions")).json()).data.sessions.length, 0);
  service.source = "backend";
  history.failure.assistantWrite = true;
  assert.equal((await send(body)).status, 500);
  assert.equal((await (await read("sessions")).json()).data.sessions.length, 0);
  assert.equal((await read("exchanges/" + body.requestId)).status, 404);
  history.failure.assistantWrite = false;
  assert.equal((await send(body)).status, 200);
});

test("persisted FAQ fallback retains its source after reload", async t => {
  const { send, read, service } = await setup(t);
  service.reply = { ...answer, used_llm: false };
  const posted = (await (await send({ message: "Cara pesan?" })).json()).data;
  const saved = (await (await read("sessions/" + posted.sessionId)).json()).data.turns[0];
  assert.equal(saved.data.used_llm, false);
  assert.deepEqual(saved.data.sources, ["faq:1"]);
  assert.equal(saved.data.answer, posted.answer);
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
  prisma.$transaction = async (_queries, options) => {
    assert.equal(options.isolationLevel, "RepeatableRead");
    return [[{ id: "c", name: "Produk" }], [{ ...product, categoryId: "c", weightGram: 500, lowStockThreshold: 10 }],
      [{ id: "b" }], [{ branchId: "b", productId: product.id, stockQuantity: 7 }]];
  };
  const response = await localFetch(snapshot, { headers: { "x-internal-key": process.env.INTERNAL_API_KEY } });
  assert.equal(response.headers.get("cache-control"), "no-store");
  const data = await response.json();
  assert.deepEqual(Object.keys(data).sort(), ["branch_stock", "branches", "categories", "products"]);
  assert.equal(data.products[0].category_id, "c");
  assert.equal(data.products[0].weight_gram, 500);
  assert.deepEqual(data.branch_stock, [{ branch_id: "b", product_id: product.id, stock_quantity: 7 }]);
});
