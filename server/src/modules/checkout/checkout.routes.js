import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.js";
import { districtListRequest, quoteCheckoutRequest, validateCheckoutRequest } from "./checkout.controller.js";

const router = Router();

function preventCaching(req, res, next) {
  res.set("Cache-Control", "no-store");
  next();
}

const customerCheckout = [preventCaching, authenticate, authorize("CUSTOMER")];
router.get("/districts", ...customerCheckout, districtListRequest);
router.post("/validate", ...customerCheckout, validateCheckoutRequest);
router.post("/quote", ...customerCheckout, quoteCheckoutRequest);

export default router;
