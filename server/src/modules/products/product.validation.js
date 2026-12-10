import { z } from "zod";

const positiveInteger = (min, max) =>
  z
    .string()
    .regex(/^[0-9]+$/, "Parameter harus berupa bilangan bulat positif.")
    .transform(Number)
    .pipe(
      z
        .number()
        .int()
        .min(min, `Nilai minimal adalah ${min}.`)
        .max(max, `Nilai maksimal adalah ${max}.`),
    );

export const productQuerySchema = z
  .object({
    search: z
      .string()
      .trim()
      .max(100, "Pencarian maksimal 100 karakter.")
      .optional(),

    categoryId: z.uuid("ID kategori tidak valid.").optional(),

    page: positiveInteger(1, 10000).default(1),

    limit: positiveInteger(1, 60).default(12),

    sort: z
      .enum(["name_asc", "name_desc", "price_asc", "price_desc", "newest"])
      .default("name_asc"),
  })
  .strict();

export function formatProductErrors(error) {
  const fields = {};

  for (const issue of error.issues) {
    const key = issue.path[0] ?? "query";

    if (!fields[key]) {
      fields[key] = issue.message;
    }
  }

  return fields;
}

export const productIdSchema = z.object({
  id: z.uuid("ID produk tidak valid."),
});