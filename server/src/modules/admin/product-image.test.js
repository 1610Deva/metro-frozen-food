import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import sharp from "sharp";
import { imageLimit, normalizeProductImage, storeProductImage } from "./product-image.js";

const matchesError = (status, code) => (error) => error.status === status && error.errors.code === code;
const pixel = { create: { width: 1300, height: 650, channels: 3, background: "#1c385d" } };

test("JPEG, PNG and WebP normalize to still WebP within limits, without metadata or enlargement", async () => {
  for (const format of ["jpeg", "png", "webp"]) {
    const fixture = await sharp(pixel).withMetadata().toFormat(format).toBuffer();
    const normalized = await normalizeProductImage(fixture, "image/" + format);
    const metadata = await sharp(normalized).metadata();
    assert.equal(metadata.format, "webp");
    assert.equal(metadata.width, 1200);
    assert.equal(metadata.height, 600);
    assert.equal(metadata.exif, undefined);
    assert.equal(metadata.icc, undefined);
  }
  const portrait = await sharp(pixel).withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const rotated = await sharp(await normalizeProductImage(portrait, "image/jpeg")).metadata();
  assert.deepEqual([rotated.width, rotated.height], [600, 1200]);
  const small = await sharp({ create: { width: 2, height: 1, channels: 3, background: "red" } }).png().toBuffer();
  const kept = await sharp(await normalizeProductImage(small, "image/png")).metadata();
  assert.deepEqual([kept.width, kept.height], [2, 1]);
});

test("rejects unsupported, forged, invalid, oversized, animated and excess-resolution inputs", async () => {
  const png = await sharp(pixel).png().toBuffer();
  await assert.rejects(normalizeProductImage(png, "image/svg+xml"), matchesError(415, "IMAGE_TYPE"));
  await assert.rejects(normalizeProductImage(png, "image/jpeg"), matchesError(400, "IMAGE_INVALID"));
  await assert.rejects(normalizeProductImage(png.subarray(0, 12), "image/png"), matchesError(400, "IMAGE_INVALID"));
  await assert.rejects(normalizeProductImage(Buffer.alloc(imageLimit + 1), "image/png"), matchesError(413, "IMAGE_TOO_LARGE"));
  // Container-level guard rejects animation chunks even if the decoder would expose a single frame.
  const animatedPng = Buffer.concat([png.subarray(0, 8), Buffer.from("000000086163544c000000020000000000000000", "hex"), png.subarray(8)]);
  await assert.rejects(normalizeProductImage(animatedPng, "image/png"), matchesError(400, "IMAGE_ANIMATED"));
  const animatedWebpHeader = Buffer.from("524946461600000057454250565038580a00000002000000000000000000", "hex");
  await assert.rejects(normalizeProductImage(animatedWebpHeader, "image/webp"), matchesError(400, "IMAGE_ANIMATED"));
  const large = await sharp({ create: { width: 4001, height: 4000, channels: 3, background: "white" } }).png().toBuffer();
  await assert.rejects(normalizeProductImage(large, "image/png"), matchesError(400, "IMAGE_PIXELS"));
});

const env = {
  METRO_PROOF_STORAGE_URL: "https://storage.invalid",
  METRO_PROOF_SERVICE_KEY: "synthetic-test-credential",
  METRO_PRODUCT_IMAGE_BUCKET: "metro-product-images",
  METRO_PROOF_BUCKET: "metro-payment-proofs",
};
const bucket = (isPublic = true, id = env.METRO_PRODUCT_IMAGE_BUCKET) => Response.json({ id, public: isPublic });

test("storage uses public bucket verification and an immutable digest of normalized bytes", async () => {
  const bytes = Buffer.from("normalized output");
  const calls = [];
  const result = await storeProductImage(bytes, { env, fetcher: (url, options) => {
    calls.push([url, options]);
    return calls.length === 1 ? bucket() : new Response(null, { status: 200 });
  } });
  assert.equal(calls[0][0], "https://storage.invalid/storage/v1/bucket/metro-product-images");
  assert.equal(calls[1][1].headers["x-upsert"], "false");
  assert.equal(calls[1][1].headers["Content-Type"], "image/webp");
  assert.match(result.imageUrl, /\/object\/public\/metro-product-images\/v1\/[0-9a-f]{64}\.webp$/);
  assert.equal(result.imageUrl.includes(env.METRO_PROOF_SERVICE_KEY), false);
  assert.equal(calls[1][0].replace("/object/", "/object/public/"), result.imageUrl);
  assert.ok(calls.every(([, options]) => options.redirect === "error"));
});

test("duplicate responses succeed only if stored bytes match", async () => {
  const bytes = Buffer.from("expected");
  const verify = (stored) => {
    let count = 0;
    return storeProductImage(bytes, { env, fetcher: (url) => {
      count += 1;
      if (count === 1) return bucket();
      if (count === 2) return Response.json({ code: "KeyAlreadyExists" }, { status: 409 });
      assert.match(url, /\/object\/authenticated\/metro-product-images\/v1\//);
      return new Response(stored);
    } });
  };
  assert.ok((await verify(bytes)).imageUrl);
  await assert.rejects(verify("unexpected"), matchesError(503, "IMAGE_STORAGE_UNAVAILABLE"));
  await assert.rejects(verify(Buffer.concat([bytes, Buffer.from(" extra")])), matchesError(503, "IMAGE_STORAGE_UNAVAILABLE"));
});

test("rejects absent configuration, proof bucket collision, private or wrong bucket, and transport errors", async () => {
  const bytes = Buffer.from("test");
  for (const invalid of [{}, { ...env, METRO_PROOF_BUCKET: env.METRO_PRODUCT_IMAGE_BUCKET }]) {
    await assert.rejects(storeProductImage(bytes, { env: invalid, fetcher: () => assert.fail("must not connect") }),
      matchesError(503, "IMAGE_STORAGE_CONFIG"));
  }
  for (const metadata of [bucket(false), bucket(true, "other")]) {
    await assert.rejects(storeProductImage(bytes, { env, fetcher: () => metadata }), matchesError(503, "IMAGE_STORAGE_CONFIG"));
  }
  await assert.rejects(storeProductImage(bytes, { env, fetcher: () => { throw new Error("fake"); } }),
    matchesError(503, "IMAGE_STORAGE_UNAVAILABLE"));
});

test("upload HTTP endpoint gates raw body with auth, origin, account and byte limits", async (t) => {
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  // Explicitly disable storage for this HTTP test. Storage behavior is covered with injected fetch above.
  const oldBucket = process.env.METRO_PRODUCT_IMAGE_BUCKET;
  process.env.METRO_PRODUCT_IMAGE_BUCKET = "";
  t.after(() => {
    if (oldBucket === undefined) delete process.env.METRO_PRODUCT_IMAGE_BUCKET;
    else process.env.METRO_PRODUCT_IMAGE_BUCKET = oldBucket;
  });
  const { default: prisma } = await import("../../lib/prisma.js");
  const { signToken, COOKIE_NAME } = await import("../../lib/token.js");
  const { default: app } = await import("../../app.js");
  const admin = { id: "qa-admin", role: "ADMIN" };
  const customer = { id: "qa-customer", role: "CUSTOMER" };
  const originalUser = prisma.user;
  prisma.user = { findUnique: ({ where }) => [admin, customer].find((user) => user.id === where.id) };
  t.after(() => { prisma.user = originalUser; });
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + "/api/admin/products/image";
  const valid = { Origin: process.env.CLIENT_URL || "http://localhost:5173", "X-Checkout-Account": admin.id };
  const post = (user, headers, body = Buffer.from("invalid")) => fetch(url, { method: "POST", body, headers: {
    "Content-Type": "image/png", ...(user && { Cookie: COOKIE_NAME + "=" + signToken(user) }), ...headers,
  } });
  async function expect(response, status, code) {
    const result = await response;
    assert.equal(result.status, status);
    assert.equal(result.headers.get("cache-control"), "no-store");
    const data = await result.json();
    assert.equal(data.success, false);
    if (code) assert.equal(data.errors?.code, code);
  }
  await expect(post(null, { "Content-Type": "application/json" }), 401);
  await expect(post(customer, valid), 403);
  await expect(post(admin, { Origin: valid.Origin }), 403, "ACCOUNT_CHANGED");
  await expect(post(admin, { ...valid, Origin: "https://invalid.example" }), 403, "ORIGIN_DENIED");
  await expect(post(admin, { ...valid, "Content-Type": "image/gif" }), 415, "IMAGE_TYPE");
  await expect(post(admin, { ...valid, "Content-Encoding": "gzip" }), 415, "IMAGE_ENCODING");
  await expect(post(admin, valid), 400, "IMAGE_INVALID");
  await expect(post(admin, valid, Buffer.alloc(imageLimit + 1)), 413, "IMAGE_TOO_LARGE");
  const png = await sharp(pixel).png().toBuffer();
  await expect(post(admin, valid, png), 503, "IMAGE_STORAGE_CONFIG");
});
