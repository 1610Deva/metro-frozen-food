import { Router } from "express";
import { guard, handle, handleAdminDatabaseError, parse, requireJson } from "./catalog.routes.js";
import { branchParam, branchQuery, historyQuery, mutationKeyParam, overviewQuery, pairParam, slugParam, stockMutationBody } from "./inventory.validation.js";
import { getInventoryPair, listInventory, listMovements, resolveInventoryBranch } from "./inventory.service.js";
import { applyStockMovement, recoverStockMovement } from "./inventory-write.service.js";

const router = Router();
router.get("/inventory", ...guard, handle((req) => listInventory(parse(overviewQuery, req.query))));
router.get("/inventory/branches/by-slug/:slug", ...guard, handle((req) =>
  resolveInventoryBranch(parse(slugParam, req.params).slug)));
router.get("/inventory/branches/:branchId", ...guard, handle((req) =>
  listInventory(parse(branchQuery, req.query), parse(branchParam, req.params).branchId)));
router.get("/inventory/branches/:branchId/products/:productId", ...guard, handle((req) =>
  getInventoryPair(parse(pairParam, req.params))));
router.get("/inventory/movements", ...guard, handle((req) => listMovements(parse(historyQuery, req.query))));
router.get("/inventory/movements/:mutationKey", ...guard, handle((req) =>
  recoverStockMovement(req.user.id, parse(mutationKeyParam, req.params).mutationKey)));
router.post("/inventory/branches/:branchId/products/:productId/movements", ...guard, requireJson, handle((req) =>
  applyStockMovement(req.user.id, parse(pairParam, req.params), parse(stockMutationBody, req.body)),
(result) => result.replayed ? 200 : 201));
router.use("/inventory", handleAdminDatabaseError);

export default router;
