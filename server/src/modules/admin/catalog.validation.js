import { z } from "zod";

const text = (max) => z.string().trim().min(1, "Wajib diisi.").max(max, `Maksimal ${max} karakter.`)
  .refine((value) => !value.includes("\0"), "Karakter tidak valid.");
const pgInt = (min) => z.number().int().min(min).max(2147483647);
const optionalText = (max) => text(max).nullable().optional();
const uuid = z.uuid("ID tidak valid.").transform((id) => id.toLowerCase());

const imageUrl = text(2048).refine((value) => {
  if (/[\\\s\u0000-\u001f\u007f]/u.test(value)) return false;
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try {
    const url = new URL(value);
    return /^https?:\/\//i.test(value) && !url.username && !url.password;
  } catch {
    return false;
  }
}, "Gunakan URL HTTP/HTTPS atau jalur aset yang diawali satu garis miring.");

const coordinate = (max) => z.string().trim().regex(/^-?\d{1,3}(?:\.\d{1,7})?$/, "Gunakan maksimal 7 angka desimal.")
  .refine((value) => Math.abs(Number(value)) <= max, `Nilai harus antara -${max} dan ${max}.`);

const product = z.strictObject({
  sku: text(50),
  name: text(150),
  categoryId: uuid,
  description: optionalText(5000),
  price: z.string().trim().regex(/^\d{1,10}(?:\.\d{1,2})?$/, "Harga harus berupa teks desimal nonnegatif dengan maksimal 2 angka desimal."),
  imageUrl: imageUrl.nullable().optional(),
  weightGram: pgInt(1).nullable().optional(),
  brand: optionalText(100),
  isActive: z.boolean().optional(),
  lowStockThreshold: pgInt(0).optional(),
  servingsPerPack: pgInt(1).nullable().optional(),
  isLauk: z.boolean().nullable().optional(),
  aliases: z.array(text(150)).max(50).optional(),
  recipeType: optionalText(100),
  cartonQty: pgInt(1).nullable().optional(),
  pricePostedAt: z.iso.date().nullable().optional(),
});

const category = z.strictObject({ name: text(100) });
const branch = z.strictObject({
  code: text(30),
  name: text(150),
  address: text(1000),
  latitude: coordinate(90),
  longitude: coordinate(180),
  isActive: z.boolean().optional(),
});

const pageNumber = (max) => z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(max));
const listFields = {
  search: z.string().trim().max(100).refine((value) => !value.includes("\0")).default(""),
  page: pageNumber(10000).default(1),
  limit: pageNumber(60).default(20),
};
const status = z.enum(["all", "active", "inactive"]).default("all");

export const idSchema = z.strictObject({ id: uuid });
export const emptyBody = z.strictObject({});
export const categoryDeletion = z.strictObject({ version: z.string().regex(/^[a-f0-9]{64}$/) });
export const catalogSchemas = {
  products: {
    create: product,
    query: z.strictObject({ ...listFields, status, categoryId: z.union([uuid, z.literal("uncategorized")]).optional(),
      sort: z.enum(["name_asc", "name_desc", "price_asc", "price_desc", "newest"]).default("name_asc") }),
  },
  categories: {
    create: category,
    query: z.strictObject({
      ...listFields, scope: z.literal("regular").optional(), summary: z.literal("global").optional(),
      sort: z.enum(["name_asc", "name_desc", "products_desc", "products_asc"]).optional(),
    }),
  },
  branches: {
    create: branch,
    query: z.strictObject({ ...listFields, status }),
  },
};

export function patchSchema(schema) {
  return schema.partial().refine((value) => Object.keys(value).length > 0, "Pilih minimal satu perubahan.");
}
