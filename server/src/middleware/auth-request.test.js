import test from "node:test";
import assert from "node:assert/strict";
import { clientOrigin, limitAuthRequests, requireAuthJson, requireAuthOrigin } from "./auth-request.js";

const local = "http://localhost:5173";
const hosted = "https://storefront.invalid";

function invoke(middleware, { origin, fetchSite, type = "application/json", email } = {}) {
  const result = { headers: {} };
  const req = {
    get: name => ({ Origin: origin, "Sec-Fetch-Site": fetchSite })[name],
    is: value => value === type,
    body: { email },
  };
  const res = {
    set(name, value) { result.headers[name] = value; return this; },
    status(code) { result.status = code; return this; },
    json() { return this; },
  };
  middleware(req, res, () => { result.status = 200; });
  return result;
}

test("hosted auth requires the exact configured HTTPS origin", () => {
  const env = { NODE_ENV: "production", CLIENT_URL: hosted };
  const guard = requireAuthOrigin(env);
  assert.equal(invoke(guard, { origin: hosted, fetchSite: "same-origin" }).status, 200);
  for (const origin of [undefined, "null", hosted + ".other.invalid", hosted + "/", local]) {
    assert.equal(invoke(guard, { origin }).status, 403);
  }
  for (const config of [undefined, local, hosted + "/", hosted + "/api", "*"]) {
    const bad = { ...env, CLIENT_URL: config };
    assert.equal(clientOrigin(bad), false);
    assert.equal(invoke(requireAuthOrigin(bad), { origin: config }).status, 403);
  }
});

test("local browser and direct API clients keep working with origin and JSON checks", () => {
  const guard = requireAuthOrigin({ NODE_ENV: "development" });
  assert.equal(invoke(guard, { origin: local }).status, 200);
  assert.equal(invoke(guard).status, 200);
  assert.equal(invoke(guard, { fetchSite: "cross-site" }).status, 403);
  assert.equal(invoke(guard, { origin: hosted }).status, 403);
  assert.equal(invoke(requireAuthJson).status, 200);
  assert.equal(invoke(requireAuthJson, { type: "text/plain" }).status, 415);
});

test("throttling normalizes email, bounds aggregate traffic, and resets with Retry-After", () => {
  let time = 1000;
  const limit = limitAuthRequests({ totalLimit: 3, emailLimit: 1, now: () => time });
  assert.equal(invoke(limit, { email: "Person@Example.invalid" }).status, 200);
  assert.deepEqual(invoke(limit, { email: " person@example.invalid " }), {
    status: 429, headers: { "Retry-After": "60" },
  });
  assert.equal(invoke(limit, { email: "other@example.invalid" }).status, 200);
  assert.equal(invoke(limit, { email: "third@example.invalid" }).status, 429);
  time += 60_000;
  assert.equal(invoke(limit, { email: "person@example.invalid" }).status, 200);
});
