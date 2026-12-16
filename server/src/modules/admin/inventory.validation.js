import { z } from "zod";

export const uuid = z.uuid().transform((id) => id.toLowerCase());
export const stockStatuses = ["NOT_CONFIGURED", "OUT_OF_STOCK", "LOW_STOCK", "IN_STOCK"];
export const movementTypes = ["RESTOCK", "REDUCTION", "ADJUSTMENT", "SALE", "CANCELLATION"];
const integerQuery = (max) => z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(max));
const paging = { page: integerQuery(10000).default(1), limit: integerQuery(50).default(20) };
const search = z.string().trim().max(100).refine((value) => !value.includes("\0")).default("");
const filters = {
  ...paging,
  search,
  categoryId: uuid.optional(),
  stockStatus: z.enum(stockStatuses).optional(),
  productStatus: z.enum(["active", "inactive", "all"]).default("active"),
};

export const overviewQuery = z.strictObject({ ...filters, branchPage: integerQuery(10000).default(1) });
export const branchQuery = z.strictObject(filters);
export const branchParam = z.strictObject({ branchId: uuid });
export const pairParam = z.strictObject({ branchId: uuid, productId: uuid });
export const slugParam = z.strictObject({ slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(150) });
export const historyQuery = z.strictObject({
  ...paging, search, branchId: uuid.optional(), productId: uuid.optional(),
  movementType: z.enum(movementTypes).optional(),
  from: z.iso.date().optional(), to: z.iso.date().optional(),
}).refine(({ from, to }) => !from || !to || from <= to, {
  path: ["to"], message: "Tanggal akhir tidak boleh mendahului tanggal awal.",
});

export const maxStock = 2147483647;
const timestamp = z.iso.datetime({ precision: 3 });
const expected = z.strictObject({
  id: uuid,
  quantity: z.number().int().min(0).max(maxStock),
  updatedAt: timestamp,
  auditVersion: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
}).nullable();
const shared = {
  mutationKey: uuid, expected,
  reason: z.string().trim().min(1).max(500).refine((value) => !value.includes("\0"), "Alasan berisi karakter tidak valid."),
};
const positive = z.number().int().min(1).max(maxStock);
export const stockMutationBody = z.discriminatedUnion("operation", [
  z.strictObject({ ...shared, operation: z.literal("RESTOCK"), quantity: positive }),
  z.strictObject({ ...shared, operation: z.literal("REDUCTION"), quantity: positive }),
  z.strictObject({ ...shared, operation: z.literal("ADJUSTMENT"), targetQuantity: z.number().int().min(0).max(maxStock) }),
]);
export const mutationKeyParam = z.strictObject({ mutationKey: uuid });
