import * as branchService from "./branch.service.js";
import {
  branchIdSchema,
  branchInventoryQuerySchema,
  formatBranchErrors,
} from "./branch.validation.js";

export async function getBranches(req, res) {
  const branches = await branchService.getAllBranches();

  return res.status(200).json({
    success: true,
    data: branches,
  });
}

export async function getBranchDetail(req, res) {
  const parsed = branchIdSchema.safeParse(req.params);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Parameter tidak valid.",
      errors: formatBranchErrors(parsed.error),
    });
  }

  const { id } = parsed.data;

  const branch = await branchService.getBranchById(id);

  if (!branch) {
    return res.status(404).json({
      success: false,
      message: "Cabang tidak ditemukan.",
    });
  }

  return res.status(200).json({
    success: true,
    data: branch,
  });
}

export async function getBranchInventory(req, res) {
  const parsedParams = branchIdSchema.safeParse(req.params);

  if (!parsedParams.success) {
    return res.status(400).json({
      success: false,
      message: "Parameter tidak valid.",
      errors: formatBranchErrors(parsedParams.error),
    });
  }

  const parsedQuery = branchInventoryQuerySchema.safeParse(req.query);

  if (!parsedQuery.success) {
    return res.status(400).json({
      success: false,
      message: "Query parameter tidak valid.",
      errors: formatBranchErrors(parsedQuery.error),
    });
  }

  const { id } = parsedParams.data;

  const result = await branchService.getBranchInventory(id, parsedQuery.data);

  if (!result) {
    return res.status(404).json({
      success: false,
      message: "Cabang tidak ditemukan.",
    });
  }

  return res.status(200).json({
    success: true,
    data: result.data,
    meta: result.meta,
  });
}
