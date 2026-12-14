import { FulfillmentMethod, Prisma } from "@prisma/client";
import { z } from "zod";
import { MAX_ORDER_AMOUNT } from "../lib/order-money.js";

const PICKUP_POLICY = {
  id: "metro-self-pickup",
  version: "1",
  source: "CONFIRMED",
  currency: "IDR",
  fees: { [FulfillmentMethod.SELF_PICKUP]: new Prisma.Decimal(0) },
};

// Currency amounts are decimal strings, with at most two fractional digits.
// Reject invalid precision instead of rounding a configured customer tariff.
const feeSchema = z.string().regex(/^(0|[1-9]\d{0,9})(\.\d{1,2})?$/)
  .transform((amount) => new Prisma.Decimal(amount))
  .refine((amount) => amount.gte(0) && amount.lte(MAX_ORDER_AMOUNT));
const deliveryFees = z.object({
  direct: feeSchema,
  batch: feeSchema,
});

export function shippingPolicyFor(fulfillmentMethod, env = process.env) {
  if (fulfillmentMethod === FulfillmentMethod.SELF_PICKUP) return { policy: PICKUP_POLICY };

  const enabled = env.METRO_SHIPPING_DEMO_ENABLED;
  if (enabled === undefined || enabled === "false") return { unavailable: "DEMO_DISABLED" };
  if (enabled !== "true") return { unavailable: "INVALID_CONFIGURATION" };

  const direct = env.METRO_SHIPPING_DEMO_DIRECT_FEE_IDR;
  const batch = env.METRO_SHIPPING_DEMO_BATCH_FEE_IDR;
  if (!direct || !batch) return { unavailable: "MISSING_CONFIGURATION" };

  const result = deliveryFees.safeParse({ direct, batch });
  if (!result.success) return { unavailable: "INVALID_CONFIGURATION" };

  return {
    policy: {
      id: "metro-demo-customer-shipping",
      version: `1:${result.data.direct.toFixed(2)}:${result.data.batch.toFixed(2)}`,
      source: "DEMO",
      currency: "IDR",
      fees: {
        [FulfillmentMethod.DIRECT_DELIVERY]: result.data.direct,
        [FulfillmentMethod.BATCH_DELIVERY]: result.data.batch,
      },
    },
  };
}
