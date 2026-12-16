import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.js";
import { listAreas, recommendBranch } from "./branch-recommendation.js";
import { chat } from "./chat.js";

const router = Router();
const requests = new Map();
let resetAt = 0;

// A shared one-minute window keeps only active customers in memory.
function limitRequests(req, res, next) {
  const now = Date.now();
  if (now >= resetAt) {
    requests.clear();
    resetAt = now + 60_000;
  }
  const isChat = req.route.path === "/chat";
  const key = (isChat ? "chat:" : "branches:") + req.user.id;
  const count = requests.get(key) ?? 0;
  if (count >= (isChat ? 10 : 20)) {
    res.set("Retry-After", String(Math.ceil((resetAt - now) / 1000)));
    return res.status(429).json({ success: false, message: "Terlalu banyak permintaan. Coba lagi sebentar." });
  }
  requests.set(key, count + 1);
  next();
}

function preventCaching(req, res, next) {
  res.set("Cache-Control", "no-store");
  next();
}

const customer = [preventCaching, authenticate, authorize("CUSTOMER"), limitRequests];
router.get("/areas", ...customer, listAreas);
router.post("/branches/recommend", ...customer, recommendBranch);
router.post("/chat", ...customer, chat);

export default router;
