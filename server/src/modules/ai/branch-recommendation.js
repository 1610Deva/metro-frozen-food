import { z } from "zod";

const coordinates = {
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
};
const areasSchema = z.array(z.object({
  name: z.string().min(1), ...coordinates, is_approximate: z.boolean(),
}));
const requestSchema = z.strictObject({
  ...coordinates,
  method: z.enum(["self_pickup", "direct_delivery", "batch_delivery"]),
  items: z.array(z.strictObject({
    product_id: z.uuid().toLowerCase(),
    quantity: z.int().min(1).max(1000),
  })).min(1).max(50).refine(items => new Set(items.map(item => item.product_id)).size === items.length),
});

// Keep only the public recommendation fields. Checkout calculates the actual tariff.
const branch = z.object({
  id: z.uuid(), name: z.string().min(1), address: z.string(), ...coordinates,
  distance_km: z.number().nonnegative(), duration_min: z.number().nonnegative(),
  is_nearest: z.boolean(), can_fulfill: z.boolean(), in_delivery_range: z.boolean(),
  shipping_fee_estimate: z.number().nonnegative(), extra_fee: z.number().nonnegative(),
  missing_items: z.array(z.object({
    product_id: z.uuid(), name: z.string(), requested: z.int().positive(), available: z.int().nonnegative(),
  })),
});
const responseSchema = z.object({
  status: z.enum(["NEAREST_AVAILABLE", "ALTERNATIVE_BRANCH", "OUT_OF_RANGE", "UNAVAILABLE"]),
  message: z.string(), recommended: branch.nullable(), branches: z.array(branch).min(1),
  requires_confirmation: z.boolean(), fee_is_dummy: z.boolean(),
  distance_source: z.enum(["osrm_jarak_jalan", "estimasi_garis_lurus"]),
}).refine(({ status, recommended, branches }) => {
  if (status === "UNAVAILABLE" || status === "OUT_OF_RANGE") return recommended === null;
  return recommended?.can_fulfill && recommended.in_delivery_range && !recommended.missing_items.length &&
    recommended.is_nearest === (status === "NEAREST_AVAILABLE") &&
    branches.some(item => item.id === recommended.id && item.can_fulfill && item.in_delivery_range);
});

export function listAreas(req, res) {
  return requestAI(res, "/v1/areas", areasSchema);
}

export function recommendBranch(req, res) {
  if (!req.is("application/json")) return res.status(415).json({ success: false, message: "Gunakan Content-Type application/json." });
  const input = requestSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ success: false, message: "Periksa lokasi, metode pengiriman, dan isi keranjang." });
  return requestAI(res, "/v1/branches/recommend", responseSchema, input.data);
}

async function requestAI(res, path, schema, body) {
  const fail = (status, message) => res.status(status).json({ success: false, message });
  const base = process.env.AI_SERVICE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.INTERNAL_API_KEY?.trim();
  const unavailable = "Rekomendasi cabang sedang tidak tersedia. Silakan pilih cabang secara manual.";
  if (!base || !key) return fail(503, unavailable);

  const signal = AbortSignal.timeout(12_000);
  try {
    const response = await fetch(base + path, {
      method: body ? "POST" : "GET", redirect: "error", signal,
      headers: { "Content-Type": "application/json", "x-internal-key": key },
      body: JSON.stringify(body),
    });
    if (response.status === 422) return fail(422, "Rekomendasi tidak tersedia untuk keranjang ini. Periksa produk atau pilih cabang secara manual.");
    if (!response.ok) return fail(503, unavailable);

    const result = schema.safeParse(await response.json());
    if (!result.success) return fail(502, unavailable);
    return res.json({ success: true, data: result.data });
  } catch (error) {
    if (signal.aborted) return fail(504, unavailable);
    return fail(error instanceof SyntaxError ? 502 : 503, unavailable);
  }
}
