import { createHash } from "node:crypto";

// Creation history carries this immutable, versioned intent digest. Keep v1 readable on replay.
export const INTENT_NOTE_PREFIX = "Pesanan dibuat. order-intent-v1:";

export const byProductId = (a, b) => a.productId < b.productId ? -1 : a.productId > b.productId ? 1 : 0;

export function canonicalQuote({
  items, subtotal, shippingFee, total, currency, policyId, policyVersion,
}) {
  return {
    items: items.map(({ productId, quantity, unitPrice, lineSubtotal }) =>
      ({ productId, quantity, unitPrice, lineSubtotal })).sort(byProductId),
    subtotal, shippingFee, total, currency, policyId, policyVersion,
  };
}

export function currentQuote(snapshot) {
  return canonicalQuote({
    ...snapshot,
    currency: snapshot.quote.currency,
    policyId: snapshot.quote.policyId,
    policyVersion: snapshot.quote.policyVersion,
  });
}

export function creationNote({ input, acceptedQuote, checkoutKey }) {
  const { branchId, items, fulfillmentMethod, recipientName, recipientPhone,
    deliveryAddress, deliveryArea, coordinates } = input;
  const canonical = {
    checkoutKey, branchId,
    items: items.map(({ productId, quantity }) => ({ productId, quantity })).sort(byProductId),
    fulfillmentMethod, recipientName, recipientPhone,
    deliveryAddress: deliveryAddress ?? null,
    deliveryArea: deliveryArea ?? null,
    coordinates: coordinates ? { latitude: coordinates.latitude, longitude: coordinates.longitude } : null,
    acceptedQuote: canonicalQuote(acceptedQuote),
  };
  const hash = createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
  return INTENT_NOTE_PREFIX + hash;
}
