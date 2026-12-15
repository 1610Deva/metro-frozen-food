import { FulfillmentMethod } from "@prisma/client";
import { z } from "zod";

export const MAX_CHECKOUT_ITEMS = 100;
const MAX_QUANTITY = 2_147_483_647; // PostgreSQL integer
const idSchema = z.uuid("ID tidak valid.").transform((value) => value.toLowerCase());
const itemsSchema = z.array(z.strictObject({
  productId: idSchema,
  quantity: z.number("Jumlah harus berupa angka.").int("Jumlah harus bulat.")
    .min(1, "Jumlah minimal 1.").max(MAX_QUANTITY, "Jumlah melebihi batas."),
})).min(1, "Keranjang harus berisi produk.")
  .max(MAX_CHECKOUT_ITEMS, "Maksimal 100 jenis produk per validasi.")
  .refine(
    (items) => new Set(items.map(({ productId }) => productId)).size === items.length,
    "Produk duplikat tidak diperbolehkan.",
  );

const requiredText = (label, max) => z.string(`${label} harus berupa teks.`).trim()
  .min(1, `${label} wajib diisi.`).max(max, `${label} maksimal ${max} karakter.`);

const recipientPhone = requiredText("Nomor telepon", 30)
  .refine((phone) => /^\+?[0-9][0-9 ()-]*[0-9]$/.test(phone) &&
    /^\d{7,15}$/.test(phone.replace(/[^0-9]/g, "")),
  "Masukkan nomor telepon dengan 7–15 digit dan awalan + jika diperlukan.");

const base = {
  branchId: idSchema,
  items: itemsSchema,
  recipientName: requiredText("Nama penerima", 150),
  recipientPhone,
};

const delivery = {
  deliveryAddress: requiredText("Alamat pengiriman", 1000),
  coordinates: z.strictObject({
    latitude: z.number().finite().min(-90).max(90),
    longitude: z.number().finite().min(-180).max(180),
  }).optional(),
};

const deliveryArea = requiredText("Area pengiriman", 80);

export const checkoutSchema = z.discriminatedUnion("fulfillmentMethod", [
  z.strictObject({ ...base, fulfillmentMethod: z.literal(FulfillmentMethod.SELF_PICKUP) }),
  z.strictObject({
    ...base, ...delivery,
    fulfillmentMethod: z.literal(FulfillmentMethod.DIRECT_DELIVERY),
    deliveryArea: deliveryArea.optional(),
  }),
  z.strictObject({
    ...base, ...delivery,
    fulfillmentMethod: z.literal(FulfillmentMethod.BATCH_DELIVERY),
    deliveryArea,
  }),
]);

export function formatCheckoutErrors(error) {
  const fields = {};
  for (const issue of error.issues) {
    const key = issue.path[0] ?? "body";
    if (Object.hasOwn(fields, key)) continue;
    if (issue.code === "unrecognized_keys") {
      fields[key] = "Ada kolom yang tidak diperbolehkan untuk metode ini.";
    } else if (key === "fulfillmentMethod") {
      fields[key] = "Pilih metode pengiriman yang tersedia.";
    } else if (key === "coordinates") {
      fields[key] = "Sertakan latitude dan longitude yang valid sebagai satu pasangan.";
    } else {
      fields[key] = issue.message;
    }
  }
  return fields;
}
