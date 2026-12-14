import { z } from "zod";
import {
  checkoutSchema,
  formatCheckoutErrors,
  MAX_CHECKOUT_ITEMS,
} from "../checkout/checkout.validation.js";

export const checkoutKeySchema = z
  .uuid("Kunci checkout tidak valid.")
  .transform((value) => value.toLowerCase());
const money = z
  .string()
  .regex(
    /^(0|[1-9]\d{0,9})\.\d{2}$/,
    "Gunakan nominal desimal dengan dua angka pecahan.",
  );
const quantity = z.number().int().min(1).max(2_147_483_647);
const policyField = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_.:-]+$/);
const quoteSchema = z.strictObject({
  items: z
    .array(
      z.strictObject({
        productId: checkoutKeySchema,
        quantity,
        unitPrice: money,
        lineSubtotal: money,
      }),
    )
    .min(1)
    .max(MAX_CHECKOUT_ITEMS)
    .refine(
      (items) =>
        new Set(items.map(({ productId }) => productId)).size === items.length,
      "Produk kuotasi duplikat tidak diperbolehkan.",
    ),
  subtotal: money,
  shippingFee: money,
  total: money,
  currency: z.literal("IDR"),
  policyId: policyField,
  policyVersion: policyField,
});

const orderSchema = z.discriminatedUnion(
  "fulfillmentMethod",
  checkoutSchema.options.map((schema) =>
    schema.extend({
      checkoutKey: checkoutKeySchema,
      acceptedQuote: quoteSchema,
    }),
  ),
);

export function parseOrderInput(body) {
  const result = orderSchema.safeParse(body);
  if (!result.success) return { fields: formatCheckoutErrors(result.error) };
  const { checkoutKey, acceptedQuote, ...input } = result.data;
  const quantities = new Map(
    input.items.map(({ productId, quantity }) => [productId, quantity]),
  );
  if (
    acceptedQuote.items.length !== quantities.size ||
    acceptedQuote.items.some(
      (item) => quantities.get(item.productId) !== item.quantity,
    )
  ) {
    return {
      fields: {
        acceptedQuote: "Produk dan jumlah kuotasi harus sesuai isi pesanan.",
      },
    };
  }
  return { input, checkoutKey, acceptedQuote };
}
