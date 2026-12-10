import { Router } from "express";

import { getProducts, getProductDetail } from "./product.controller.js";

const router = Router();

router.get("/", getProducts);
router.get("/:id", getProductDetail);

export default router;
