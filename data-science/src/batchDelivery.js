import { isDeepStrictEqual } from "node:util";

const DAY = 86_400_000;
const CYCLE = 2 * DAY;
const ANCHOR = Date.parse("2026-09-01T00:00:00+07:00");

// Daftar zona mengikuti notebook. Cabang tetap berasal dari Order.branchId.
const zones = [
  "Benowo", "Pakal", "Asemrowo", "Tandes", "Sambikerep", "Lakarsantri",
  "Wiyung", "Dukuh Pakis", "Sukomanunggal", "Sawahan", "Bubutan",
  "Tegalsari", "Genteng", "Krembangan", "Pabean Cantian", "Semampir",
  "Simokerto", "Karang Pilang", "Jambangan", "Gayungan", "Wonokromo",
  "Wonocolo", "Bulak", "Kenjeran", "Tambaksari", "Mulyorejo", "Gubeng",
  "Sukolilo", "Rungkut", "Gunung Anyar", "Tenggilis Mejoyo",
];

function timestamp(value) {
  if (value instanceof Date) return value.getTime();
  // Hindari penafsiran waktu berdasarkan zona lokal server.
  if (typeof value !== "string" || !/T.*(Z|[+-]\d\d:\d\d)$/.test(value)) return NaN;
  return Date.parse(value);
}

function shippingDate(time) {
  const period = Math.floor((time - ANCHOR) / CYCLE);
  return ANCHOR + (period + 1) * CYCLE;
}

function zoneFor(area) {
  const name = typeof area === "string" ? area.trim().replace(/\s+/g, " ").toLowerCase() : "";
  return zones.find(zone => zone.toLowerCase() === name);
}

// Slot simulasi 15.00–17.00 WIB pada hari kirim menurut siklus notebook.
export function demoBatchSlot(area, createdAt, notBefore = createdAt) {
  const zoneCode = zoneFor(area);
  const first = shippingDate(timestamp(createdAt)) + 15 * 3_600_000;
  const cycles = Math.max(0, Math.ceil((timestamp(notBefore) - first) / CYCLE));
  const start = first + cycles * CYCLE;
  if (!zoneCode || !Number.isFinite(start)) return null;
  return {
    zoneCode,
    slotStart: new Date(start).toISOString(),
    slotEnd: new Date(start + 2 * 3_600_000).toISOString(),
  };
}

export function calculateDeliveryCost(stopCount) {
  if (!Number.isSafeInteger(stopCount) || stopCount < 1) {
    throw new RangeError("Jumlah tujuan harus bilangan bulat positif.");
  }
  const baseFee = 15000;
  const feePerStop = stopCount === 1 ? 0 : 3000;
  const estimatedCost = baseFee + feePerStop * stopCount;
  const separateEstimatedCost = baseFee * stopCount;
  return {
    estimatedCost,
    separateEstimatedCost,
    costBreakdown: {
      isSimulation: true, currency: "IDR", baseFee, feePerStop, stopCount,
      savings: separateEstimatedCost - estimatedCost,
    },
  };
}

// Satu pemanggilan untuk satu slot operasional yang diberikan backend.
export function generateBatches({ orders, slotStart, slotEnd }) {
  const start = timestamp(slotStart);
  const end = timestamp(slotEnd);
  if (!(start < end)) throw new RangeError("Slot pengiriman tidak valid.");

  const groups = new Map();
  const seen = new Set();
  const reviewOrderIds = [];
  for (const order of orders) {
    const { id, branchId, deliveryZone, fulfillmentMethod, status, batchId } = order;
    if (fulfillmentMethod !== "BATCH_DELIVERY" || status !== "WAITING_FOR_BATCH" || batchId !== null) continue;
    if (typeof id !== "string" || !id.trim() || seen.has(id)) {
      throw new Error("ID kandidat kosong atau duplikat.");
    }
    seen.add(id);

    const zoneCode = zoneFor(deliveryZone);
    const time = timestamp(order.createdAt);
    const day = shippingDate(time);
    const requestedStart = timestamp(order.requestedSlotStart);
    const requestedEnd = timestamp(order.requestedSlotEnd);
    // Jadwal ulang harus persis sesuai slot demo yang tersimpan. Urutan tetap berdasarkan waktu pesan.
    const later = start >= day + CYCLE && requestedStart === start && requestedEnd === end
      ? demoBatchSlot(zoneCode, order.createdAt, order.requestedSlotStart) : null;
    const fitsSchedule = (day <= start && end <= day + DAY && requestedStart <= start && end <= requestedEnd) ||
      (later && timestamp(later.slotStart) === start && timestamp(later.slotEnd) === end);
    if (!zoneCode || typeof branchId !== "string" || !branchId.trim() || !fitsSchedule) {
      reviewOrderIds.push(id);
      continue;
    }

    const key = JSON.stringify([branchId, zoneCode]);
    if (!groups.has(key)) groups.set(key, { branchId, zoneCode, members: [] });
    groups.get(key).members.push({ id, time });
  }

  const batches = [];
  const singleOrderIds = [];
  for (const { branchId, zoneCode, members } of groups.values()) {
    if (members.length === 1) {
      singleOrderIds.push(members[0].id);
      continue;
    }
    members.sort((a, b) => a.time - b.time || a.id.localeCompare(b.id, "en"));
    batches.push({
      branchId, zoneCode,
      slotStart: new Date(start).toISOString(),
      slotEnd: new Date(end).toISOString(),
      orderIds: members.map(member => member.id),
      ...calculateDeliveryCost(members.length),
    });
  }
  return { batches, singleOrderIds, reviewOrderIds };
}

// Bandingkan usulan dengan hasil perhitungan ulang dari pesanan terbaru.
export function validateBatch(batch, currentOrders) {
  const { batches } = generateBatches({
    orders: currentOrders, slotStart: batch.slotStart, slotEnd: batch.slotEnd,
  });
  return batches.some(current => isDeepStrictEqual(current, batch));
}
