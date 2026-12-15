export function checkoutQuoteKey(sessionKey, revision, cart, blocked) {
  return JSON.stringify([
    sessionKey, revision, cart.branchId, blocked,
    cart.cartItems.map(({ productId, quantity, unitPrice }) => [productId, quantity, unitPrice]),
  ]);
}

export function isCurrentCheckoutRequest(active, request, isCurrentSession) {
  return active === request && !request.controller.signal.aborted && isCurrentSession(request.sessionKey);
}

export function reviewedQuoteChanged(previous, current) {
  if (!previous || !current) return false;
  if (previous.shippingFee !== current.shippingFee || previous.subtotal !== current.subtotal ||
    previous.total !== current.total || previous.quote.policyVersion !== current.quote.policyVersion ||
    previous.quote.policyId !== current.quote.policyId || previous.quote.policySource !== current.quote.policySource) return true;

  const reviewedPrices = new Map(previous.items.map(({ productId, unitPrice }) => [productId, unitPrice]));
  return reviewedPrices.size !== current.items.length ||
    current.items.some(({ productId, unitPrice }) => reviewedPrices.get(productId) !== unitPrice);
}
