import { z } from "zod";
import prisma from "../../lib/prisma.js";
import { callAI } from "./ai-client.js";
import { ChatError, chatUuid, listSessions, loadSession, persistExchange, prepareExchange, recoverExchange } from "./chat-history.js";

const count = z.int().positive().max(100_000_000);
const context = z.strictObject({
  budget: count.optional(), days: count.optional(), people: count.optional(),
  meals_per_day: count.optional(), awaiting: z.literal("budget").optional(),
});
const chatRequest = z.strictObject({
  message: z.string().trim().min(1).max(500).refine(value => !value.includes("\0")),
  requestId: chatUuid,
  sessionId: chatUuid.optional(),
  expectedVersion: z.iso.datetime({ precision: 3 }).optional(),
  branch_id: chatUuid.optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
}).refine(body => (body.latitude === undefined) === (body.longitude === undefined)
  && Boolean(body.sessionId) === Boolean(body.expectedVersion));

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

export function chatHandler(handler) {
  return async (req, res, next) => {
    try { await handler(req, res); }
    catch (error) {
      if (!(error instanceof ChatError)) return next(error);
      return res.status(error.status).json({ success: false, message: error.message, errors: { code: error.code } });
    }
  };
}

const empty = z.strictObject({});
const listQuery = z.strictObject({ page: z.string().regex(/^\d{1,4}$/).transform(Number)
  .pipe(z.number().int().min(1).max(1000)).default(1) });
const historyQuery = z.strictObject({ before: z.iso.datetime({ precision: 3 }).optional() });
const invalidQuery = () => new ChatError(400, "CHAT_INVALID_QUERY", "Parameter riwayat tidak valid.");
export async function chatSessions(req, res) {
  const query = listQuery.safeParse(req.query);
  if (!query.success) throw invalidQuery();
  return res.json({ success: true, data: await listSessions(req.user.id, query.data.page) });
}
export async function chatSession(req, res) {
  const id = chatUuid.safeParse(req.params.id);
  const query = historyQuery.safeParse(req.query);
  if (!id.success || !query.success) throw invalidQuery();
  return res.json({ success: true, data: await loadSession(req.user.id, id.data, query.data.before) });
}
export async function chatExchange(req, res) {
  const id = chatUuid.safeParse(req.params.id);
  if (!id.success || !empty.safeParse(req.query).success) throw invalidQuery();
  return res.json({ success: true, data: await recoverExchange(req.user.id, id.data) });
}

function sendExchange(res, exchange) {
  const { sessionId, version, turn } = exchange;
  return res.json({ success: true, data: { ...turn.data, sessionId, version,
    requestId: turn.id, message: turn.message, createdAt: turn.createdAt } });
}

export async function chat(req, res) {
  const fail = (status, message) => res.status(status).json({ success: false, message });
  if (!req.is("application/json")) return fail(415, "Gunakan Content-Type application/json.");
  const input = chatRequest.safeParse(req.body);
  if (!input.success) return fail(400, "Periksa data percakapan dan isi pesan sepanjang 1–500 karakter.");

  const prepared = await prepareExchange(req.user.id, input.data);
  if (prepared.replay) return sendExchange(res, prepared.replay);
  const { message, branch_id, latitude, longitude } = input.data;
  // Fail closed if the service is configured to answer from its standalone dummy catalog.
  const health = await callAI("/health", catalogHealth, undefined, 3_000);
  if (!health.data) return fail(503, "Katalog Asisten Metro belum tersedia. Silakan coba lagi nanti.");
  const { data, status } = await callAI("/v1/assistant/chat", reply,
    { message, branch_id, latitude, longitude, context: context.parse(prepared.context) }, 30_000);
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
  const productCards = data.products.map(id => {
    const product = byId.get(id);
    return { id: product.id, name: product.name, price: product.price.toString() };
  });
  const { answer, intent, used_llm, context: nextContext, recipes, handoff: contact, suggestions, sources } = data;
  return sendExchange(res, await persistExchange(req.user.id, input.data, prepared.hash, {
    answer, intent, used_llm, context: nextContext, recipes, handoff: contact, suggestions, sources, productCards,
  }));
}
