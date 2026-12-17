import assert from "node:assert/strict";
import test from "node:test";
import { normalizeAdminError } from "./admin-feedback.js";
import { buildProductInput } from "./product-form-input.js";

test("duplicate feedback requires the backend code and correct resource field", () => {
  for (const [resource, field, title] of [
    ["products", "sku", "SKU Sudah Digunakan"],
    ["categories", "name", "Nama Kategori Sudah Digunakan"],
    ["branches", "code", "Kode Cabang Sudah Digunakan"],
  ]) {
    const error = { status: 409, errors: { code: "DUPLICATE", fields: { [field]: "Nilai harus unik." } } };
    const mapped = normalizeAdminError(error, { resource, input: { [field]: "QA-019" } });
    assert.equal(mapped.title, title);
    assert.equal(mapped.field, field);
    assert.equal(mapped.fields[field], "Nilai harus unik.");
    assert.match(mapped.detail, /QA-019/);
  }
  assert.equal(normalizeAdminError({ status: 409 }, { resource: "products" }).title, "Perubahan Berbenturan");
  assert.equal(normalizeAdminError({ status: 409, errors: { code: "DUPLICATE", fields: { name: "x" } } },
    { resource: "products" }).title, "Perubahan Berbenturan");
});

test("safe feedback distinguishes dependency, validation, session and uncertain outcome", () => {
  const normalize = (status, code, resource, fields) => normalizeAdminError({ status, errors: { code, fields } }, { resource });
  assert.equal(normalize(409, "CATEGORY_DELETE_CHANGED", "categories").review, true);
  assert.equal(normalize(409, "SYSTEM_CATEGORY_PROTECTED", "categories").title, "Kategori Sistem Dilindungi");
  assert.equal(normalize(409, "RESOURCE_IN_USE", "branches").title, "Cabang Masih Digunakan");
  assert.equal(normalize(409, "BRANCH_HAS_OPEN_WORK", "branches").title, "Cabang Masih Beroperasi");
  assert.equal(normalize(400, "INVALID_INPUT", "branches", { longitude: "x" }).field, "longitude");
  assert.equal(normalize(400, "INVALID_INPUT", "products", { price: "x" }).title, "Harga Tidak Valid");
  assert.equal(normalize(401, undefined, "products").blocked, true);
  assert.equal(normalize(404, "NOT_FOUND", "products").review, true);
  for (const [status, code] of [[0], [503], [503, "WRITE_OUTCOME_UNCERTAIN"], [409, "CONCURRENT_CHANGE"]]) {
    const feedback = normalize(status, code, "products");
    assert.equal(feedback.review, true);
    assert.equal(feedback.action, "Periksa Data Terbaru");
  }
  const upload = normalizeAdminError({ status: 0 }, { resource: "products", stage: "upload" });
  assert.match(upload.description, /Penyimpanan produk belum dimulai/);
  assert.equal(upload.review, undefined);
  assert.equal(normalizeAdminError({ status: 503, errors: { code: "IMAGE_STORAGE_CONFIG" } }, { stage: "upload" }).title,
    "Penyimpanan Gambar Belum Siap");
});

test("editing preserves category and metadata omitted in PATCH, and leaves image changes to upload workflow", () => {
  const item = {
    name: "Produk QA", sku: "QA", categoryId: "category", price: "12.00", isActive: true,
    aliases: [" QA original "], description: null, brand: null, recipeType: "Legacy",
    pricePostedAt: null, weightGram: 300, lowStockThreshold: 5, servingsPerPack: null,
    cartonQty: null, isLauk: false, imageUrl: "https://example.test/old.png",
  };
  const form = new FormData();
  for (const [name, value] of Object.entries(item)) {
    if (name !== "imageUrl") form.set(name, String(value ?? ""));
  }
  form.set("name", "  Nama baru  ");
  assert.deepEqual(buildProductInput(form, item), { body: { name: "Nama baru" }, errors: {} });
  form.set("categoryId", "");
  assert.ok(buildProductInput(form, item).errors.categoryId);
  form.set("aliases", "a".repeat(151));
  assert.ok(buildProductInput(form, item).errors.aliases);
});
