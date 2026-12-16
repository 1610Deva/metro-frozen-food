// Run explicitly against the local demo services. No customer login or order writes.
import assert from "node:assert/strict";

const web = "http://127.0.0.1:" + (process.env.PORT || 5000) + "/api";
const ai = process.env.AI_SERVICE_URL?.trim().replace(/\/+$/, "");
const key = process.env.INTERNAL_API_KEY?.trim();
assert.ok(ai && key, "Muat AI_SERVICE_URL dan INTERNAL_API_KEY dari konfigurasi server.");

async function read(url, options) {
  const response = await fetch(url, { ...options, redirect: "error", signal: AbortSignal.timeout(12_000) });
  assert.ok(response.ok, "Permintaan integrasi gagal (HTTP " + response.status + ").");
  return response.json();
}

const health = await read(ai + "/health");
assert.ok(["web_api", "backend"].includes(health.data), "AI Service harus menggunakan katalog website.");
const [product] = (await read(web + "/products?limit=1")).data;
assert.ok(product, "Katalog demo membutuhkan minimal satu produk aktif.");
const { branches } = (await read(web + "/products/" + product.id + "/availability")).data;
assert.ok(branches.length, "Katalog demo membutuhkan cabang aktif.");
const result = await read(ai + "/v1/branches/recommend", {
  method: "POST",
  headers: { "Content-Type": "application/json", "x-internal-key": key },
  body: JSON.stringify({
    latitude: -7.32, longitude: 112.77, method: "self_pickup",
    items: [{ product_id: product.id, quantity: 1 }],
  }),
});
assert.equal(result.branches.length, branches.length);
for (const row of branches) {
  const match = result.branches.find(candidate => candidate.id === row.branch.id);
  assert.ok(match, "ID cabang AI dan web berbeda.");
  assert.equal(match.can_fulfill, row.isAvailable, "Ketersediaan stok berbeda. Ulangi setelah cache 15 detik berakhir.");
}
console.log("Ketersediaan satu produk sesuai pada " + branches.length + " cabang aktif.");
