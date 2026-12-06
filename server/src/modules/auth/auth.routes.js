import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import { login, logout, me, register } from "./auth.controller.js";

const router = Router();

router.post("/register", register);
router.post("/login", login);
router.post("/logout", logout);
router.get("/me", authenticate, me);

export default router;
