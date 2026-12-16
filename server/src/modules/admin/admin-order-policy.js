import { activeBatchSlot, replacementSlot } from "../../config/batch-policy.js";

const beforeHandoff = new Set(["PENDING", "CONFIRMED", "PROCESSING", "READY_FOR_PICKUP"]);

export function orderReplacement(order, now = new Date()) {
  if (order.fulfillmentMethod !== "BATCH_DELIVERY" || order.batchId ||
      !["PENDING", "WAITING_FOR_BATCH"].includes(order.status)) return null;
  return replacementSlot(order, undefined, now);
}

export function orderActions(order, nextSlot = orderReplacement(order)) {
  const { status, fulfillmentMethod, batchId, payment } = order;
  const pickup = fulfillmentMethod === "SELF_PICKUP";
  const batch = fulfillmentMethod === "BATCH_DELIVERY";
  if (nextSlot && status === "WAITING_FOR_BATCH") return ["RESCHEDULE"];
  if (batchId || (batch && status !== "PENDING") || (!batch && !pickup && fulfillmentMethod !== "DIRECT_DELIVERY")) return [];

  const matchedAmount = payment?.amount.equals(order.totalAmount);
  const transfer = matchedAmount && payment.method === "BANK_TRANSFER";
  const cashMethodMatches = !batch && matchedAmount && payment.method === (pickup ? "PAY_AT_STORE" : "COD");
  const paid = (transfer || cashMethodMatches) && payment.status === "PAID";
  const cash = cashMethodMatches && payment.status === "PENDING_PAYMENT";
  const actions = [];
  if (status === "PENDING" && transfer && payment.status === "AWAITING_VERIFICATION" && payment.proofObjectKey) {
    actions.push("APPROVE_TRANSFER", "REJECT_TRANSFER");
  }
  if ((pickup ? status === "READY_FOR_PICKUP" : status === "OUT_FOR_DELIVERY") && cash) actions.push("CONFIRM_CASH");
  if (status === "PENDING" && (paid || cash)) actions.push("CONFIRM");
  if (status === "CONFIRMED" && (paid || cash)) actions.push("PROCESS");
  if (status === "PROCESSING" && pickup && (paid || cash)) actions.push("READY_FOR_PICKUP");
  if (status === "PROCESSING" && !pickup && (paid || cash)) actions.push("DISPATCH");
  if ((pickup ? status === "READY_FOR_PICKUP" : status === "OUT_FOR_DELIVERY") && paid) actions.push("COMPLETE");

  // An outstanding transfer must be reviewed before releasing its allocation.
  const canRelease = !payment || cash || (transfer && payment.status === "REJECTED");
  if (beforeHandoff.has(status) && canRelease) {
    actions.push("CANCEL");
    if (status === "PENDING") actions.push("REJECT_ORDER");
  }
  if (batch && !activeBatchSlot(order)) {
    if (nextSlot) actions.push("RESCHEDULE");
    return actions.filter(action => action !== "APPROVE_TRANSFER" && action !== "CONFIRM");
  }
  return actions;
}

export const nextOrderStatus = {
  CONFIRM: "CONFIRMED",
  PROCESS: "PROCESSING",
  READY_FOR_PICKUP: "READY_FOR_PICKUP",
  DISPATCH: "OUT_FOR_DELIVERY",
  COMPLETE: "COMPLETED",
  CANCEL: "CANCELLED",
  REJECT_ORDER: "REJECTED",
};
