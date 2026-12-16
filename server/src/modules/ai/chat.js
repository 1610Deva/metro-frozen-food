import { z } from "zod";
import prisma from "../../lib/prisma.js";
import { callAI } from "./ai-client.js";

const count = z.int().positive().max(100_000_000);
const context = z.strictObject({
  budget: count.optional(), days: count.optional(), people: count.optional(),
  meals_per_day: count.optional(), awaiting: z.literal("budget").optional(),
});
const chatRequest = z.strictObject({
  message: z.string().trim().min(1).max(500),
  context: context.default({}),
  branch_id: z.uuid().optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
}).refine(body => (body.latitude === undefined) === (body.longitude === undefined));

const recipe = z.object({
  id: z.string(), title: z.string(), minutes: count, portions: count,
  extra_ingredients: z.array(z.string()), steps: z.array(z.string()), is_dummy: z.boolean(),
});
const plan = z.object({
  budget: count, target_portions: count,
  options: z.array(z.object({
    total: z.int().nonnegative(), remaining: z.int().nonnegative(), portions: count,
    covers_target: z.boolean(),
    items: z.array(z.object({ product_id: z.uuid(), quantity: count })).max(8),
  })).max(3),
});
const handoff = z.object({
  type: z.literal("whatsapp"), reason: z.string(),
  url: z.string().regex(/^https:\/\/wa\.me\/[1-9]\d{7,14}(?:\?text=[^\s#&]*)?$/).nullable(),
});
const reply = z.object({
  answer: z.string().trim().min(1), intent: z.string().min(1), used_llm: z.boolean(),
  context, products: z.array(z.uuid()).max(8), recipes: z.array(recipe).max(3),
  plan: plan.nullable(), handoff: handoff.nullable(),
  suggestions: z.array(z.string().trim().min(1).max(500)).max(6),
  sources: z.array(z.string()),
});
const catalogHealth = z.object({ status: z.literal("ok"), data: z.enum(["web_api", "backend"]) });

export async function chat(req, res) {
  const fail = (status, message) => res.status(status).json({ success: false, message });
  if (!req.is("application/json")) return fail(415, "Gunakan Content-Type application/json.");
  const input = chatRequest.safeParse(req.body);
  if (!input.success) return fail(400, "Periksa data percakapan dan isi pesan sepanjang 1–500 karakter.");

  // Fail closed if the service is configured to answer from its standalone dummy catalog.
  const health = await callAI("/health", catalogHealth, undefined, 3_000);
  if (!health.data) return fail(503, "Katalog Asisten Metro belum tersedia. Silakan coba lagi nanti.");
  const { data, status } = await callAI("/v1/assistant/chat", reply, input.data, 30_000);
  if (status === 422) return fail(422, "Periksa pesan dan cabang pilihan, lalu coba lagi.");
  if (!data) return fail(status, "Asisten Metro sedang tidak tersedia. Silakan coba lagi nanti.");

  const planIds = data.plan?.options.flatMap(option => option.items.map(item => item.product_id)) ?? [];
  const ids = [...new Set([...data.products, ...planIds])];
  const products = ids.length ? await prisma.product.findMany({
    where: { id: { in: ids }, isActive: true },
    select: { id: true, name: true, price: true },
  }) : [];
  if (products.length !== ids.length) return fail(409, "Katalog telah berubah. Silakan minta rekomendasi baru.");
  const byId = new Map(products.map(product => [product.id, product]));
  const productCards = data.products.map(id => byId.get(id));
  return res.json({ success: true, data: { ...data, productCards } });
}
