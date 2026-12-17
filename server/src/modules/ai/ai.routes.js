import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.js";
import { listAreas, recommendBatchCoverage, recommendBranch } from "./branch-recommendation.js";
import { chat, chatExchange, chatHandler, chatSession, chatSessions } from "./chat.js";
import { orderWriteOrigin } from "../orders/order.routes.js";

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
  const path = req.route.path;
  const isChat = path === "/chat";
  const key = (isChat ? "chat:" : path.startsWith("/chat/") ? "history:" : "branches:") + req.user.id;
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
router.post("/branches/coverage", ...customer, recommendBatchCoverage);
function bindAccount(req, res, next) {
  if (req.get("X-Checkout-Account") !== req.user.id) {
    return res.status(403).json({ success: false, message: "Akun aktif berubah. Buka kembali Asisten Metro." });
  }
  next();
}

router.get("/chat/sessions", ...customer, bindAccount, chatHandler(chatSessions));
router.get("/chat/sessions/:id", ...customer, bindAccount, chatHandler(chatSession));
router.get("/chat/exchanges/:id", ...customer, bindAccount, chatHandler(chatExchange));
router.post("/chat", ...customer, bindAccount, orderWriteOrigin, chatHandler(chat));

export default router;
