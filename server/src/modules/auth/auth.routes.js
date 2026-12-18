import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import { limitAuthRequests, requireAuthJson, requireAuthOrigin } from "../../middleware/auth-request.js";
import { login, logout, me, register } from "./auth.controller.js";

const router = Router();

const trustedOrigin = requireAuthOrigin();
const limitRegistration = limitAuthRequests({ totalLimit: 60, emailLimit: 5 });
const limitLogin = limitAuthRequests({ totalLimit: 180, emailLimit: 12 });

router.post("/register", trustedOrigin, requireAuthJson, limitRegistration, register);
router.post("/login", trustedOrigin, requireAuthJson, limitLogin, login);
router.post("/logout", trustedOrigin, logout);
router.get("/me", authenticate, me);

export default router;
