import { Router } from "express";

import {
  getProducts,
  getProductDetail,
  getProductAvailability,
} from "./product.controller.js";

const router = Router();

router.get("/", getProducts);
router.get("/:id/availability", getProductAvailability);
router.get("/:id", getProductDetail);

export default router;
