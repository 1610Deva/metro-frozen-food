import { demoBatchSlot } from "../../../data-science/src/batchDelivery.js";
import { bankInstructions } from "../modules/orders/payment-proof.js";

// Explicit demo coverage only. Never infer a branch from a customer address.
export function demoZones(env = process.env) {
  if (env.NODE_ENV === "production" || env.METRO_BATCH_DEMO_ENABLED !== "true") return null;
  try {
    const zones = JSON.parse(env.METRO_BATCH_DEMO_ZONES);
    return zones && Object.values(zones).some(list => Array.isArray(list) && list.length) ? zones : null;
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
  return coveredSlot(demoZones(env), input.branchId, input.deliveryArea, now);
}
