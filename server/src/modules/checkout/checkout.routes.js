import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.js";
import { validateCheckoutRequest } from "./checkout.controller.js";

const router = Router();

router.post("/validate", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
}, authenticate, authorize("CUSTOMER"), validateCheckoutRequest);

export default router;
