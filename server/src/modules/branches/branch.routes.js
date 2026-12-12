import { Router } from "express";

import {
  getBranches,
  getBranchDetail,
  getBranchInventory,
} from "./branch.controller.js";

const router = Router();

router.get("/", getBranches);
router.get("/:id/products", getBranchInventory);
router.get("/:id", getBranchDetail);

export default router;
