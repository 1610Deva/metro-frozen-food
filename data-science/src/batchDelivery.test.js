import test from "node:test";
import assert from "node:assert/strict";
import { calculateDeliveryCost, demoBatchSlot, generateBatches, validateBatch } from "./batchDelivery.js";

test("slot demo memetakan kecamatan dan berganti tepat pada tengah malam WIB", () => {
  assert.deepEqual(demoBatchSlot(" gunung  ANYAR ", "2026-09-30T23:59:59+07:00"), {
    zoneCode: "Gunung Anyar", slotStart: "2026-10-01T08:00:00.000Z", slotEnd: "2026-10-01T10:00:00.000Z",
  });
  assert.equal(demoBatchSlot("Rungkut", "2026-10-01T00:00:00+07:00").slotStart, "2026-10-03T08:00:00.000Z");
  assert.equal(demoBatchSlot("Zona lain", new Date()), null);
  assert.equal(demoBatchSlot("Rungkut", "2026-10-01"), null);
});

const slot = {
  slotStart: "2026-09-03T15:00:00+07:00",
  slotEnd: "2026-09-03T17:00:00+07:00",
};

function order(id, changes = {}) {
  return {
    id, branchId: "branch-1", deliveryZone: "Rungkut",
    fulfillmentMethod: "BATCH_DELIVERY", status: "WAITING_FOR_BATCH", batchId: null,
    createdAt: new Date("2026-09-01T08:00:00+07:00"),
    requestedSlotStart: slot.slotStart, requestedSlotEnd: slot.slotEnd,
    ...changes,
  };
}

const generate = orders => generateBatches({ orders, ...slot });

test("jadwal ulang mengikuti siklus dua hari dan dapat digabung dengan pesanan baru", () => {
  const first = order("A");
  const next = demoBatchSlot("Rungkut", first.createdAt, "2026-09-07T15:01:00+07:00");
  assert.equal(next.slotStart, "2026-09-09T08:00:00.000Z");
  const moved = { requestedSlotStart: next.slotStart, requestedSlotEnd: next.slotEnd };
  const orders = [order("B", { ...moved, createdAt: "2026-09-08T10:00:00+07:00" }), order("A", moved)];
  assert.deepEqual(generateBatches({ orders, ...next }).batches[0].orderIds, ["A", "B"]);
  const wrongDay = { slotStart: "2026-09-08T08:00:00Z", slotEnd: "2026-09-08T10:00:00Z" };
  const invalid = order("A", { requestedSlotStart: wrongDay.slotStart, requestedSlotEnd: wrongDay.slotEnd });
  assert.deepEqual(generateBatches({ orders: [invalid], ...wrongDay }).reviewOrderIds, ["A"]);
});

test("input kosong dan pesanan yang tidak memenuhi syarat diabaikan", () => {
  const empty = { batches: [], singleOrderIds: [], reviewOrderIds: [] };
  assert.deepEqual(generate([]), empty);
  assert.deepEqual(generate([
    order("A", { fulfillmentMethod: "DIRECT_DELIVERY" }),
    order("B", { status: "COMPLETED" }),
    order("C", { batchId: "existing" }),
    order("D", { batchId: undefined }),
  ]), empty);
});

test("batas dua hari WIB dan urutan waktu lalu ID", () => {
  const result = generate([
    order("C", { createdAt: "2026-09-02T16:59:59.999Z" }),
    order("B", { deliveryZone: " rungKUT " }), order("A"),
    order("D", { createdAt: "2026-09-02T17:00:00Z" }),
  ]);
  assert.deepEqual(result.batches[0].orderIds, ["A", "B", "C"]);
  assert.equal(result.batches[0].zoneCode, "Rungkut");
  assert.deepEqual(result.reviewOrderIds, ["D"]);
});

test("29 dan 30 September dikirim 1 Oktober meski melewati batas bulan", () => {
  const slotStart = new Date("2026-10-01T15:00:00+07:00");
  const slotEnd = new Date("2026-10-01T17:00:00+07:00");
  const orders = [29, 30].map(day => order(String(day), {
    createdAt: "2026-09-" + day + "T09:00:00+07:00",
    requestedSlotStart: slotStart, requestedSlotEnd: slotEnd,
  }));
  const result = generateBatches({ orders, slotStart, slotEnd });
  assert.deepEqual(result.batches[0].orderIds, ["29", "30"]);
  assert.equal(result.batches[0].slotStart, slotStart.toISOString());
});

test("cabang atau zona berbeda menghasilkan perjalanan terpisah", () => {
  const result = generate([
    order("A"), order("B", { branchId: "branch-2" }),
    order("C", { deliveryZone: "Sukolilo" }), order("D"),
  ]);
  assert.deepEqual(result.singleOrderIds, ["B", "C"]);
  assert.deepEqual(result.batches.map(batch => batch.orderIds), [["A", "D"]]);
});

test("kapasitas batch tidak dibatasi oleh batas API rute AI", () => {
  const orders = Array.from({ length: 26 }, (_, i) => order(String(i)));
  const result = generate(orders);
  assert.equal(result.batches.length, 1);
  assert.equal(new Set(result.batches[0].orderIds).size, 26);
  assert.equal(result.batches[0].estimatedCost, 93000);
});

test("data tidak lengkap atau slot tidak cocok perlu ditinjau", () => {
  const result = generate([
    order("A", { deliveryZone: null }), order("B", { deliveryZone: "Tidak dikenal" }),
    order("C", { requestedSlotStart: null, requestedSlotEnd: null }),
    order("D", { requestedSlotEnd: "2026-09-03T16:59:00+07:00" }),
    order("E", { branchId: "" }), order("F", { createdAt: "2026-09-01T08:00:00" }),
    order("G", { requestedSlotStart: "2026-09-03T14:00:00+07:00" }),
  ]);
  assert.deepEqual(result.reviewOrderIds, ["A", "B", "C", "D", "E", "F"]);
  assert.deepEqual(result.singleOrderIds, ["G"]);
});

test("ID ganda dan slot operasional tidak valid ditolak", () => {
  assert.throws(() => generate([order("A"), order("A")]), /duplikat/);
  assert.throws(() => generateBatches({ orders: [], ...slot, slotEnd: slot.slotStart }), RangeError);
});

test("tarif simulasi untuk satu perjalanan dan penghematan", () => {
  for (const [count, cost, savings] of [[1, 15000, 0], [2, 21000, 9000], [3, 24000, 21000], [7, 36000, 69000]]) {
    const result = calculateDeliveryCost(count);
    assert.equal(result.estimatedCost, cost);
    assert.equal(result.separateEstimatedCost, count * 15000);
    assert.equal(result.costBreakdown.savings, savings);
    assert.equal(result.costBreakdown.isSimulation, true);
  }
  for (const count of [0, -1, 1.5]) assert.throws(() => calculateDeliveryCost(count), RangeError);
});

test("validasi ulang menolak perubahan anggota, status, atau biaya", () => {
  const orders = [order("A"), order("B")];
  const [batch] = generate(orders).batches;
  assert.equal(validateBatch(batch, orders), true);
  assert.equal(validateBatch(batch, [...orders, order("C")]), false);
  assert.equal(validateBatch(batch, [order("A"), order("B", { batchId: "taken" })]), false);
  assert.equal(validateBatch(batch, [order("A"), order("B", { status: "COMPLETED" })]), false);
  assert.equal(validateBatch({ ...batch, estimatedCost: 0 }, orders), false);
});
