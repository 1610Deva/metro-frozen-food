import { raw, Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.js";
import { isTemporaryDatabaseError } from "../../middleware/error.js";
import { catalogSchemas, categoryDeletion, emptyBody, idSchema, patchSchema } from "./catalog.validation.js";
import { CatalogError, getCatalogItem, listCatalog, previewCategoryDeletion, writeCatalog } from "./catalog.service.js";
import { imageError, imageLimit, normalizeProductImage, storeProductImage, supportsImageType } from "./product-image.js";

const router = Router();

function prepare(req, res, next) {
  res.set("Cache-Control", "no-store");
  next();
}

function bindAccount(req, res, next) {
  const expected = req.get("X-Checkout-Account");
  const write = req.method !== "GET" && req.method !== "HEAD";
  if ((write || expected !== undefined) && expected !== req.user.id) {
    return res.status(403).json({ success: false, message: "Akun aktif berubah. Silakan masuk kembali.", errors: { code: "ACCOUNT_CHANGED" } });
  }
  if (write && req.get("Origin") !== (process.env.CLIENT_URL || "http://localhost:5173")) {
    return res.status(403).json({ success: false, message: "Asal permintaan tidak diizinkan.", errors: { code: "ORIGIN_DENIED" } });
  }
  next();
}

export function requireJson(req, res, next) {
  if (!req.is("application/json")) {
    return res.status(400).json({ success: false, message: "Gunakan payload JSON." });
  }
  next();
}

export function parse(schema, input) {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const fields = Object.fromEntries(result.error.issues.map((issue) => [
    issue.path[0] ?? "form",
    issue.code === "unrecognized_keys" ? "Ada field yang tidak diizinkan." : issue.message,
  ]));
  throw new CatalogError(400, "Data tidak valid. Periksa kembali isian.", "INVALID_INPUT", fields);
}

export function handle(run, status = 200) {
  return async (req, res) => {
    try {
      const data = await run(req);
      return res.status(typeof status === "function" ? status(data) : status).json({ success: true, data });
    } catch (error) {
      if (!(error instanceof CatalogError)) throw error;
      return res.status(error.status).json({ success: false, message: error.message, errors: error.errors });
    }
  };
}

const rawImage = raw({ type: () => true, limit: imageLimit, inflate: false });

function imageType(req) {
  return req.get("Content-Type")?.split(";", 1)[0].trim().toLowerCase();
}

function readImage(req, res, next) {
  const fail = (code) => {
    const error = imageError(code);
    return res.status(error.status).json({ success: false, message: error.message, errors: error.errors });
  };
  if ((req.get("Content-Encoding") ?? "identity").toLowerCase() !== "identity") return fail("IMAGE_ENCODING");
  if (!supportsImageType(imageType(req))) return fail("IMAGE_TYPE");
  rawImage(req, res, (error) => {
    if (error) return fail(error.type === "entity.too.large" ? "IMAGE_TOO_LARGE" : "IMAGE_INVALID");
    next();
  });
}

export const guard = [prepare, authenticate, authorize("ADMIN"), bindAccount];
router.post("/products/image", ...guard, readImage, handle(async (req) =>
  storeProductImage(await normalizeProductImage(req.body, imageType(req)))));

router.get("/categories/:id/deletion-preview", ...guard, handle((req) =>
  previewCategoryDeletion(parse(idSchema, req.params).id)));
router.delete("/categories/:id", ...guard, requireJson, handle((req) => writeCatalog("categories", {
  method: "DELETE", id: parse(idSchema, req.params).id, input: parse(categoryDeletion, req.body),
})));

for (const [resource, schemas] of Object.entries(catalogSchemas)) {
  const path = "/" + resource;
  const update = patchSchema(schemas.create);
  router.get(path, ...guard, handle((req) => listCatalog(resource, parse(schemas.query, req.query))));
  router.get(path + "/:id", ...guard, handle((req) => getCatalogItem(resource, parse(idSchema, req.params).id)));
  router.post(path, ...guard, requireJson, handle((req) => writeCatalog(resource, {
    method: "POST", input: parse(schemas.create, req.body), actor: req.user.id,
  }), 201));
  router.patch(path + "/:id", ...guard, requireJson, handle((req) => writeCatalog(resource, {
    method: "PATCH", id: parse(idSchema, req.params).id, input: parse(update, req.body), actor: req.user.id,
  })));
  if (resource === "branches") router.delete(path + "/:id", ...guard, handle((req) => {
    if (req.body !== undefined) parse(emptyBody, req.body);
    return writeCatalog(resource, { method: "DELETE", id: parse(idSchema, req.params).id });
  }));
}

export function handleAdminDatabaseError(error, req, res, next) {
  if (res.headersSent || !isTemporaryDatabaseError(error)) return next(error);
  return res.status(503).json({
    success: false, message: "Database sedang tidak dapat diakses.", errors: { code: "DATABASE_UNAVAILABLE" },
  });
}

router.use(handleAdminDatabaseError);

export default router;
