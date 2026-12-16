import { FulfillmentMethod, Prisma } from "@prisma/client";
import { shippingPolicyFor } from "../../config/shipping-policy.js";
import { checkoutSlot } from "../../config/batch-policy.js";
import { MAX_ORDER_AMOUNT } from "../../lib/order-money.js";
import { checkoutSchema } from "./checkout.validation.js";

const { SELF_PICKUP, DIRECT_DELIVERY, BATCH_DELIVERY } = FulfillmentMethod;

function compareTariffs(input, subtotal, policy) {
  const direct = policy.fees[DIRECT_DELIVERY];
  const batch = policy.fees[BATCH_DELIVERY];
  if (!direct || !batch) return null;

  const alternative = input.fulfillmentMethod === DIRECT_DELIVERY ? BATCH_DELIVERY : DIRECT_DELIVERY;
  if (!checkoutSchema.safeParse({ ...input, fulfillmentMethod: alternative }).success ||
    subtotal.plus(policy.fees[alternative]).gt(MAX_ORDER_AMOUNT)) {
    return null;
  }

  return {
    directShippingFee: direct.toFixed(2),
    batchShippingFee: batch.toFixed(2),
    directMinusBatch: direct.minus(batch).toFixed(2),
  };
}

/** Price an already validated checkout snapshot. The result reserves no stock and creates no order. */
export function buildShippingQuote(input, snapshot, { env, now = new Date() } = {}) {
  const { policy, unavailable } = shippingPolicyFor(input.fulfillmentMethod, env);
  if (!policy) return { unavailable };

  const subtotal = new Prisma.Decimal(snapshot.subtotal);
  const fee = policy.fees[input.fulfillmentMethod];
  const total = subtotal.plus(fee);
  if (total.gt(MAX_ORDER_AMOUNT)) {
    return {
      issues: [{ code: "AMOUNT_LIMIT", message: "Total termasuk ongkir melebihi batas. Sesuaikan isi keranjang." }],
    };
  }

  const method = input.fulfillmentMethod;
  const batchSlot = checkoutSlot(input, now, env);
  const conditions = method === SELF_PICKUP
    ? ["Ambil pesanan di cabang setelah dikonfirmasi."]
    : ["Tarif demo untuk simulasi. Cakupan layanan dan waktu pengiriman belum diverifikasi."];
  if (method === BATCH_DELIVERY) {
    conditions.push("Pengelompokan dan jadwal masih menunggu proses admin.");
  }

  return {
    snapshot: {
      ...snapshot,
      shippingFee: fee.toFixed(2),
      total: total.toFixed(2),
      quote: {
        currency: policy.currency,
        policyId: policy.id,
        policyVersion: batchSlot
          ? [policy.version, batchSlot.zoneCode.replaceAll(" ", "_"), Date.parse(batchSlot.slotStart), Date.parse(batchSlot.slotEnd)].join(":")
          : policy.version,
        ...(batchSlot && { batchSlot }),
        policySource: policy.source,
        provisional: method === BATCH_DELIVERY,
        calculatedAt: now.toISOString(),
        conditions,
        comparison: compareTariffs(input, subtotal, policy),
      },
    },
  };
}
