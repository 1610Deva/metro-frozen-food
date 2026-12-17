import { Router } from "express";
import { z } from "zod";
import { guard, handle, handleAdminDatabaseError, parse, requireJson } from "./catalog.routes.js";
import { uuid } from "./inventory.validation.js";
import { advanceBatch, batchCandidates, createBatch, listBatches, quoteBatch } from "./admin-batches.service.js";

const router = Router();
const selection = z.strictObject({
  deliveryDate: z.iso.date(),
  slot: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Gunakan jam dan menit dalam WIB."),
  orderIds: z.array(uuid).min(2).max(3).refine(ids => new Set(ids).size === ids.length, "Pesanan duplikat."),
});
const confirm = selection.extend({ version: z.string().regex(/^[a-f0-9]{64}$/) });
const query = z.strictObject({ page: z.coerce.number().int().min(1).max(10000).default(1) });
const action = z.union([
  z.strictObject({ action: z.enum(["DISPATCH", "COMPLETE"]) }),
  z.strictObject({ action: z.literal("RESCHEDULE"), slotStart: z.iso.datetime() }),
]);

router.get("/batches/candidates", ...guard, handle(() => batchCandidates()));
router.get("/batches", ...guard, handle(req => listBatches(parse(query, req.query).page)));
router.post("/batches/quote", ...guard, requireJson, handle(req => quoteBatch(parse(selection, req.body))));
router.post("/batches", ...guard, requireJson, handle(req => createBatch(parse(confirm, req.body), req.user.id)));
router.post("/batches/:id/actions", ...guard, requireJson, handle(req =>
  advanceBatch(parse(uuid, req.params.id), parse(action, req.body), req.user.id)));
router.use("/batches", handleAdminDatabaseError);

export default router;
