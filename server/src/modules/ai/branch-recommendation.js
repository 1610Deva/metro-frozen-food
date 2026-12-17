import { z } from "zod";
import { callAI } from "./ai-client.js";
import prisma from "../../lib/prisma.js";
import { destinationDistricts } from "../../config/destination-districts.js";
import { demoZones } from "../../config/batch-policy.js";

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

const coverageSchema = z.strictObject({
  area: z.string().min(1).max(80),
  items: requestSchema.shape.items,
});

export async function recommendBatchCoverage(req, res) {
  if (!req.is("application/json")) return res.status(415).json({ success: false, message: "Gunakan Content-Type application/json." });
  const input = coverageSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ success: false, message: "Periksa kecamatan dan isi keranjang." });
  const { districts } = destinationDistricts();
  if (!districts) return res.status(503).json({ success: false, message: "Daftar kecamatan belum tersedia." });
  if (!districts.includes(input.data.area)) return res.status(400).json({ success: false, message: "Kecamatan tujuan tidak tersedia." });

  const zones = demoZones();
  if (!zones) return res.status(503).json({ success: false, message: "Cakupan batch demo belum tersedia." });
  const branchIds = Object.entries(zones).filter(([, areas]) =>
    Array.isArray(areas) && areas.includes(input.data.area)).map(([id]) => id)
    .filter(id => z.uuid().safeParse(id).success);
  if (!branchIds.length) {
    return res.json({ success: true, data: { source: "BATCH_ZONE_COVERAGE", area: input.data.area,
      status: "NO_ZONE_COVERAGE", branches: [], rejectedBranches: [] } });
  }
  const items = input.data.items;
  const [branches, products] = await Promise.all([prisma.branch.findMany({
    where: { id: { in: branchIds } },
    select: { id: true, code: true, name: true, stocks: {
      where: { productId: { in: items.map(item => item.product_id) } },
      select: { productId: true, stockQuantity: true },
    }, isActive: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  }), prisma.product.findMany({
    where: { id: { in: items.map(item => item.product_id) } },
    select: { id: true, name: true, isActive: true },
  })]);
  const byProduct = new Map(products.map(product => [product.id, product]));
  const compatible = [];
  const rejectedBranches = [];
  for (const branch of branches) {
    if (!branch.isActive) {
      rejectedBranches.push({ branchName: branch.name, reason: "INACTIVE_BRANCH", products: [] });
      continue;
    }
    const unavailable = items.flatMap(item => {
      const product = byProduct.get(item.product_id);
      const stock = branch.stocks.find(row => row.productId === item.product_id);
      const reason = !product?.isActive ? "PRODUCT_UNAVAILABLE"
        : !stock ? "UNCONFIGURED_INVENTORY"
          : stock.stockQuantity === 0 ? "OUT_OF_STOCK"
            : stock.stockQuantity < item.quantity ? "INSUFFICIENT_STOCK" : null;
      return reason ? [{ name: product?.name ?? "Produk di keranjang", reason }] : [];
    });
    if (unavailable.length) {
      rejectedBranches.push({ branchName: branch.name, reason: "INCOMPATIBLE_STOCK", products: unavailable });
    } else {
      compatible.push({ id: branch.id, code: branch.code, name: branch.name });
    }
  }
  const status = !branches.some(branch => branch.isActive) ? "NO_ACTIVE_BRANCHES"
      : !compatible.length ? "NO_COMPATIBLE_STOCK" : "ELIGIBLE";
  return res.json({ success: true, data: { source: "BATCH_ZONE_COVERAGE", area: input.data.area,
    status, branches: compatible, rejectedBranches } });
}

async function requestAI(res, path, schema, body) {
  const { status, data } = await callAI(path, schema, body);
  if (data) return res.json({ success: true, data });
  const message = status === 422
    ? "Rekomendasi tidak tersedia untuk keranjang ini. Periksa produk atau pilih cabang secara manual."
    : "Rekomendasi cabang sedang tidak tersedia. Silakan pilih cabang secara manual.";
  return res.status(status).json({ success: false, message });
}
