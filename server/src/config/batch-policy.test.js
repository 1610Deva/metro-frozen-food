import test from "node:test";
import assert from "node:assert/strict";
import { checkoutSlot, demoZones } from "./batch-policy.js";

const branchId = "00000000-0000-4000-8000-000000000001";
const coverage = { [branchId]: ["Rungkut"] };
const hosted = {
  NODE_ENV: "production",
  METRO_HOSTED_DEMO_ENABLED: "true",
  METRO_BATCH_DEMO_ENABLED: "true",
  METRO_BATCH_DEMO_ZONES: JSON.stringify(coverage),
  METRO_KECAMATAN_TUJUAN: '["Rungkut","Gubeng"]',
  METRO_SHIPPING_DEMO_ENABLED: "true",
  METRO_SHIPPING_DEMO_DIRECT_FEE_IDR: "10000",
  METRO_SHIPPING_DEMO_BATCH_FEE_IDR: "8000",
  METRO_BANK_MODE: "DEMO",
  METRO_BANK_NAME: "Contoh",
  METRO_BANK_HOLDER: "Contoh",
  METRO_BANK_ACCOUNT: "00000",
  METRO_PROOF_STORAGE_URL: "https://storage.invalid",
  METRO_PROOF_BUCKET: "synthetic-proofs",
  METRO_PROOF_SERVICE_KEY: "synthetic-test-key",
};

test("only explicit, fully configured hosted demo coverage is enabled", () => {
  assert.equal(demoZones({ ...hosted, METRO_HOSTED_DEMO_ENABLED: undefined }), null);
  assert.deepEqual(demoZones(hosted), coverage);
  const invalid = [
    { METRO_HOSTED_DEMO_ENABLED: "TRUE" },
    { METRO_BATCH_DEMO_ENABLED: "false" },
    { METRO_SHIPPING_DEMO_ENABLED: "false" },
    { METRO_SHIPPING_DEMO_DIRECT_FEE_IDR: undefined },
    { METRO_SHIPPING_DEMO_BATCH_FEE_IDR: "8000.001" },
    { METRO_BANK_MODE: "LIVE" },
    { METRO_BANK_ACCOUNT: undefined },
    { METRO_PROOF_SERVICE_KEY: undefined },
    { METRO_KECAMATAN_TUJUAN: '["Gubeng"]' },
    { METRO_BATCH_DEMO_ZONES: "broken" },
    { METRO_BATCH_DEMO_ZONES: '[["Rungkut"]]' },
    { METRO_BATCH_DEMO_ZONES: '{"invalid-branch":["Rungkut"]}' },
    { METRO_BATCH_DEMO_ZONES: JSON.stringify({ ...coverage, "invalid-branch": ["Rungkut"] }) },
    ...[[], ["Rungkut", "Rungkut"], ["Rungkut", 4]].map(areas => ({
      METRO_BATCH_DEMO_ZONES: JSON.stringify({ [branchId]: areas }),
    })),
    { METRO_BATCH_DEMO_ZONES: JSON.stringify({ [branchId]: ["Unknown"] }),
      METRO_KECAMATAN_TUJUAN: '["Unknown"]' },
  ];
  for (const changes of invalid) assert.equal(demoZones({ ...hosted, ...changes }), null, JSON.stringify(changes));
});

test("local coverage retains its behavior and an approved hosted quote uses the same slot", () => {
  const local = { ...hosted, NODE_ENV: "development", METRO_HOSTED_DEMO_ENABLED: undefined };
  assert.deepEqual(demoZones({ ...local, METRO_BANK_MODE: undefined }), coverage);
  const order = { branchId, deliveryArea: "Rungkut", fulfillmentMethod: "BATCH_DELIVERY" };
  const now = new Date("2026-12-17T02:00:00Z");
  const slot = checkoutSlot(order, now, hosted);
  assert.ok(slot);
  assert.deepEqual(slot, checkoutSlot(order, now, local));
  assert.equal(checkoutSlot({ ...order, deliveryArea: "Gubeng" }, now, hosted), null);
});
