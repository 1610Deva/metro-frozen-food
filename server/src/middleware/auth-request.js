import { createHash } from "node:crypto";

export function clientOrigin(env = process.env) {
  const production = env.NODE_ENV === "production";
  const configured = env.CLIENT_URL ?? (production ? "" : "http://localhost:5173");
  try {
    const url = new URL(configured);
    if (url.origin === configured &&
        (url.protocol === "https:" || (!production && url.protocol === "http:"))) return configured;
  } catch {
    // A malformed setting must not become a trusted origin.
  }
  return false;
}

export function requireAuthOrigin(env = process.env) {
  return (req, res, next) => {
    const origin = req.get("Origin");
    const allowed = clientOrigin(env);
    if (allowed && origin === allowed) return next();

    // Keep local API clients working, while denying browser requests from other origins.
    if (allowed && env.NODE_ENV !== "production" && origin === undefined && !req.get("Sec-Fetch-Site")) return next();
    return res.status(403).json({ success: false, message: "Asal permintaan tidak diizinkan." });
  };
}

export function requireAuthJson(req, res, next) {
  if (req.is("application/json")) return next();
  return res.status(415).json({ success: false, message: "Gunakan Content-Type application/json." });
}

// Each route owns one bounded window. No client-supplied forwarding header is trusted.
export function limitAuthRequests({ totalLimit, emailLimit, now = Date.now }) {
  const emails = new Map();
  let total = 0;
  let resetAt = 0;

  return (req, res, next) => {
    const time = now();
    if (time >= resetAt) {
      emails.clear();
      total = 0;
      resetAt = time + 60_000;
    }

    const limited = () => res.set("Retry-After", String(Math.ceil((resetAt - time) / 1000)))
      .status(429).json({ success: false, message: "Terlalu banyak permintaan. Coba lagi sebentar." });
    if (total >= totalLimit) return limited();
    total++;

    const email = req.body?.email;
    if (typeof email === "string" && email.length <= 254 && email.trim()) {
      const key = createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
      const count = emails.get(key) ?? 0;
      if (count >= emailLimit) return limited();
      emails.set(key, count + 1);
    }
    return next();
  };
}
