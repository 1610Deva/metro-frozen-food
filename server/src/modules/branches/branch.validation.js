import { z } from "zod";
import { productQuerySchema } from "../products/product.validation.js";

export const branchIdSchema = z.object({
  id: z.uuid("ID cabang tidak valid."),
});

export function formatBranchErrors(error) {
  const fields = {};

  for (const issue of error.issues) {
    const key = issue.path[0] ?? "params";

    if (!fields[key]) {
      fields[key] = issue.message;
    }
  }

  return fields;
}

export const branchInventoryQuerySchema = productQuerySchema
  .pick({
    page: true,
    limit: true,
  })
  .strict();
