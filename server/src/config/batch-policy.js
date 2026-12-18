import { demoBatchSlot } from "../../../data-science/src/batchDelivery.js";
import { z } from "zod";
import { bankInstructions } from "../modules/orders/payment-proof.js";
import { destinationDistricts } from "./destination-districts.js";
import { shippingPolicyFor } from "./shipping-policy.js";

const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta" });
const day = 86_400_000;
const dateKey = time => calendar.format(new Date(time));
const plusDays = (date, days) => new Date(Date.parse(date) + days * day).toISOString().slice(0, 10);
const earliestDate = createdAt => plusDays(dateKey(createdAt), 2);

export function batchTiming(order, now = new Date()) {
  const created = dateKey(order.createdAt);
  const waitingDays = Math.max(0, (Date.parse(dateKey(now)) - Date.parse(created)) / day);
  const waiting = order.status === "WAITING_FOR_BATCH" && !order.batchId && !order.batch && order.payment?.status === "PAID";
  return {
    earliestDate: earliestDate(order.createdAt), reviewDate: plusDays(created, 3),
    waitingDays: waiting ? waitingDays : null,
    review: !waiting || waitingDays < 3 ? null : waitingDays === 3 ? "DUE" : "OVERDUE",
  };
}

export function customerSchedule(order) {
  if (order.fulfillmentMethod !== "BATCH_DELIVERY") return {};
  const confirmed = order.batch && order.batch.status !== "CANCELLED";
  return { batchSchedule: {
    ...batchTiming(order), zoneCode: order.deliveryZone,
    ...(confirmed && { slotStart: order.batch.slotStart, slotEnd: order.batch.slotEnd }),
  } };
}

export function minimumDate(orders) {
  return orders.reduce((latest, order) => {
    const date = earliestDate(order.createdAt);
    return date > latest ? date : latest;
  }, "");
}

// The DS calendar owns the operating cycle and window. Never round a requested date silently.
export function operatingSlot(orders, now, selection) {
  const first = minimumDate(orders);
  const date = selection?.deliveryDate ?? first;
  if (date < first) return null;
  const after = Math.max(Date.parse(date + "T00:00:00+07:00"), now.getTime() + 1);
  const slot = demoBatchSlot(orders[0].deliveryZone, orders[0].createdAt, new Date(after));
  if (!slot || (selection && (dateKey(slot.slotStart) !== date || selection.slot !== slotTime(slot.slotStart)))) return null;
  return slot;
}

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit",
});
const slotTime = value => clock.format(new Date(value));

export function scheduleOptions(order, now) {
  const slot = operatingSlot([order], now);
  const next = demoBatchSlot(order.deliveryZone, order.createdAt, new Date(Date.parse(slot.slotEnd)));
  return { firstDate: dateKey(slot.slotStart), stepDays: (Date.parse(next.slotStart) - Date.parse(slot.slotStart)) / day,
    slot: slotTime(slot.slotStart), end: slotTime(slot.slotEnd) };
}

// Explicit demo coverage only. Never infer a branch from a customer address.
const hostedZoneMap = z.record(z.uuid(), z.array(z.string()).min(1));

function validHostedZones(zones, env) {
  if (env.METRO_HOSTED_DEMO_ENABLED !== "true" || !bankInstructions(env)?.demo ||
      !shippingPolicyFor("BATCH_DELIVERY", env).policy) return false;
  const { districts } = destinationDistricts(env);
  if (!districts || !hostedZoneMap.safeParse(zones).success) return false;

  const districtNames = new Set(districts);
  const referenceDate = new Date("2026-09-01T00:00:00+07:00");
  return Object.entries(zones).every(([id, areas]) =>
    id === id.toLowerCase() && new Set(areas).size === areas.length &&
    areas.every(area => districtNames.has(area) && demoBatchSlot(area, referenceDate)?.zoneCode === area));
}

export function demoZones(env = process.env) {
  if (env.METRO_BATCH_DEMO_ENABLED !== "true") return null;
  try {
    const zones = JSON.parse(env.METRO_BATCH_DEMO_ZONES);
    if (!zones || !Object.values(zones).some(list => Array.isArray(list) && list.length)) return null;
    if (env.NODE_ENV === "production" && !validHostedZones(zones, env)) return null;
    return zones;
  } catch {
    return null;
  }
}

function coveredSlot(zones, branchId, area, createdAt, notBefore) {
  const allowed = zones?.[branchId];
  if (!Array.isArray(allowed)) return null;
  const slot = demoBatchSlot(area, createdAt, notBefore);
  return slot && allowed.includes(slot.zoneCode) ? slot : null;
}

export function storedBatchSlot(order, zones = demoZones()) {
  const slot = coveredSlot(zones, order.branchId, order.deliveryZone, order.createdAt, order.requestedSlotStart);
  if (!slot || order.deliveryZone !== slot.zoneCode ||
      order.requestedSlotStart?.toISOString() !== slot.slotStart ||
      order.requestedSlotEnd?.toISOString() !== slot.slotEnd) return null;
  return slot;
}

export function activeBatchSlot(order, zones, now = new Date()) {
  return order.requestedSlotEnd > now ? storedBatchSlot(order, zones) : null;
}

export function replacementSlot(order, zones, now = new Date()) {
  if (!(order.requestedSlotEnd <= now) || !storedBatchSlot(order, zones)) return null;
  return demoBatchSlot(order.deliveryZone, order.createdAt, now);
}

export function rescheduleNote(previous, slot) {
  const date = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });
  return "Jadwal pengiriman diubah dari " + date.format(previous) + " ke " + date.format(new Date(slot.slotStart)) + " WIB.";
}

export function checkoutSlot(input, now, env = process.env) {
  if (input.fulfillmentMethod !== "BATCH_DELIVERY" || !bankInstructions(env)?.demo) return null;
  const slot = operatingSlot([{ deliveryZone: input.deliveryArea, createdAt: now }], now);
  return slot && coveredSlot(demoZones(env), input.branchId, input.deliveryArea, now, slot.slotStart);
}
