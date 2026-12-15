const RECOVERY_PREFIX = "metro-food-order-attempt-v1:";
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function readOrderAttempt(ownerId, storage = window.localStorage) {
  const raw = storage.getItem(RECOVERY_PREFIX + ownerId);
  if (raw === null) return null;
  const data = JSON.parse(raw);
  if (data?.version !== 1 || !UUID.test(data.checkoutKey) || !UUID.test(data.branchId) ||
    !/^[0-9a-f]{64}$/.test(data.quoteDigest) || !Array.isArray(data.items) || data.items.length < 1 || data.items.length > 100) {
    throw new Error("Data pemulihan tidak dapat dibaca.");
  }
  const ids = new Set();
  for (const item of data.items) {
    if (!UUID.test(item?.productId) || !Number.isInteger(item.quantity) ||
      item.quantity < 1 || item.quantity > 2_147_483_647 || ids.has(item.productId)) {
      throw new Error("Data pemulihan tidak dapat dibaca.");
    }
    ids.add(item.productId);
  }
  return {
    version: 1, checkoutKey: data.checkoutKey, branchId: data.branchId, quoteDigest: data.quoteDigest,
    items: data.items.map(({ productId, quantity }) => ({ productId, quantity })),
  };
}

export function saveOrderAttempt(ownerId, attempt, storage = window.localStorage) {
  const { checkoutKey, branchId, items, quoteDigest } = attempt;
  storage.setItem(RECOVERY_PREFIX + ownerId, JSON.stringify({
    version: 1, checkoutKey, branchId, quoteDigest, items: items.map(({ productId, quantity }) => ({ productId, quantity })),
  }));
}

export function clearOrderAttempt(ownerId, checkoutKey, storage = window.localStorage) {
  if (readOrderAttempt(ownerId, storage)?.checkoutKey === checkoutKey) storage.removeItem(RECOVERY_PREFIX + ownerId);
}

export function sameOrderCart(left, right) {
  if (left.branchId !== right.branchId || left.items.length !== right.items.length) return false;
  const quantities = new Map(left.items.map(({ productId, quantity }) => [productId, quantity]));
  return right.items.every(({ productId, quantity }) => quantities.get(productId) === quantity);
}

export function acceptedOrderQuote({ items, subtotal, shippingFee, total, quote }) {
  return {
    items: items.map(({ productId, quantity, unitPrice, lineSubtotal }) =>
      ({ productId, quantity, unitPrice, lineSubtotal })).sort((a, b) => a.productId.localeCompare(b.productId)),
    subtotal, shippingFee, total, currency: quote.currency,
    policyId: quote.policyId, policyVersion: quote.policyVersion,
  };
}

export async function orderQuoteDigest(quote) {
  const bytes = new TextEncoder().encode(JSON.stringify(quote));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (value) => value.toString(16).padStart(2, "0")).join("");
}

export function orderDetailsKey({ items, ...details }) {
  return JSON.stringify({ ...details, items: [...items].sort((a, b) => a.productId.localeCompare(b.productId)) });
}

/** Retain new lines and leave edited quantities/branches for the customer to review. */
export function reconcileOrderCart(cart, attempt) {
  if (cart.reconciledCheckoutKey === attempt.checkoutKey) return { cart, alreadyReconciled: true };
  const purchases = new Map(attempt.items.map(({ productId, quantity }) => [productId, quantity]));
  const items = cart.branchId === attempt.branchId
    ? cart.items.filter(({ productId, quantity }) => purchases.get(productId) !== quantity)
    : cart.items;
  return {
    cart: { ...cart, branchId: items.length ? cart.branchId : null, items, reconciledCheckoutKey: attempt.checkoutKey },
  };
}

const definitiveOrderConflicts = new Set(["CHECKOUT_CONFLICT", "QUOTE_CHANGED", "BATCH_POLICY_UNAVAILABLE"]);

export function classifyOrderFailure(error, hasEarlierSubmission) {
  const { code, outcome } = error.errors ?? {};
  if (code === "IDEMPOTENCY_MISMATCH") return "intent-conflict";
  if (!hasEarlierSubmission && error.status === 409 &&
    outcome === "REJECTED_NO_ORDER" && definitiveOrderConflicts.has(code)) {
    return "definitive-rejection";
  }
  return "uncertain";
}
