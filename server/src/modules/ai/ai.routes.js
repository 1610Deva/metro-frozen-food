import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.js";
import { listAreas, recommendBranch } from "./branch-recommendation.js";

const router = Router();
const requests = new Map();
let resetAt = 0;

// A shared one-minute window keeps only active customers in memory.
function limitRecommendations(req, res, next) {
  const now = Date.now();
  if (now >= resetAt) {
    requests.clear();
    resetAt = now + 60_000;
  }
  const count = requests.get(req.user.id) ?? 0;
  if (count >= 20) {
    res.set("Retry-After", String(Math.ceil((resetAt - now) / 1000)));
    return res.status(429).json({ success: false, message: "Terlalu banyak permintaan rekomendasi. Coba lagi sebentar." });
  }
  requests.set(req.user.id, count + 1);
  next();
}

function preventCaching(req, res, next) {
  res.set("Cache-Control", "no-store");
  next();
}

const customer = [preventCaching, authenticate, authorize("CUSTOMER"), limitRecommendations];
router.get("/areas", ...customer, listAreas);
router.post("/branches/recommend", ...customer, recommendBranch);

export default router;
