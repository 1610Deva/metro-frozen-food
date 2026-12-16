import { createHash } from "node:crypto";
import prisma from "../../lib/prisma.js";
import { CatalogError } from "./catalog.service.js";
import { maxStock } from "./inventory.validation.js";

const manualTypes = new Set(["RESTOCK", "REDUCTION", "ADJUSTMENT"]);
const selectMovement = {
  id: true, orderId: true, changedById: true, manualIntentHash: true,
  movementType: true, quantityChange: true, stockBefore: true, stockAfter: true, reason: true, createdAt: true,
  branchStock: { select: { id: true, branchId: true, productId: true } },
};
const terminalError = (status, code, message, fields) => {
  const error = new CatalogError(status, message, code, fields);
  error.errors.outcome = "REJECTED_NO_MOVEMENT";
  return error;
};
const changed = () => terminalError(409, "STOCK_CHANGED", "Stok berubah. Muat ulang dan tinjau saldo sebelum melanjutkan.");
const keyMismatch = () => new CatalogError(409, "Kunci pergerakan sudah digunakan atau intent tidak cocok.", "MUTATION_KEY_MISMATCH");
const uncertain = () => new CatalogError(503, "Hasil perubahan stok belum diketahui. Periksa dengan kunci yang sama.", "WRITE_OUTCOME_UNCERTAIN");

function intentHash(actor, pair, input) {
  const expected = input.expected;
  const canonical = JSON.stringify([
    actor, pair.branchId, pair.productId, input.operation,
    input.operation === "ADJUSTMENT" ? input.targetQuantity : input.quantity,
    input.reason, expected && [expected.id, expected.quantity, expected.updatedAt, expected.auditVersion],
  ]);
  return "v1:" + createHash("sha256").update(canonical).digest("hex");
}

function ownedManual(row, actor) {
  return row?.changedById === actor && row.orderId === null
    && manualTypes.has(row.movementType) && /^v1:[a-f\d]{64}$/.test(row.manualIntentHash ?? "");
}

function movementView(row) {
  const { id, movementType, quantityChange, stockBefore, stockAfter, reason, createdAt, branchStock } = row;
  return { id, movementType, quantityChange, stockBefore, stockAfter, reason, createdAt,
    branchStockId: branchStock.id, branchId: branchStock.branchId, productId: branchStock.productId };
}

function replay(row, actor, pair, hash) {
  if (!ownedManual(row, actor) || row.manualIntentHash !== hash ||
    row.branchStock.branchId !== pair.branchId || row.branchStock.productId !== pair.productId) throw keyMismatch();
  return { movement: movementView(row), replayed: true };
}

export async function recoverStockMovement(actor, mutationKey, db = prisma) {
  const row = await db.stockMovement.findUnique({ where: { id: mutationKey }, select: selectMovement });
  if (!ownedManual(row, actor)) throw new CatalogError(404, "Pergerakan belum ditemukan untuk akun ini.", "MOVEMENT_NOT_FOUND");
  return { movement: movementView(row) };
}

function calculate(before, input) {
  const after = input.operation === "ADJUSTMENT" ? input.targetQuantity
    : input.operation === "RESTOCK" ? before + input.quantity : before - input.quantity;
  if (after < 0) throw terminalError(409, "INSUFFICIENT_STOCK", "Pengurangan melebihi stok tercatat.", { quantity: "Kurangi jumlah pengurangan." });
  if (after > maxStock) throw terminalError(400, "STOCK_OVERFLOW", "Hasil melebihi batas jumlah stok.", { quantity: "Gunakan jumlah yang lebih kecil." });
  if (after === before) throw terminalError(400, "NO_STOCK_CHANGE", "Target sama dengan stok tercatat.", { targetQuantity: "Masukkan target yang berbeda." });
  return after;
}

async function writeInside(tx, actor, pair, input, hash) {
  const existing = await tx.stockMovement.findUnique({ where: { id: input.mutationKey }, select: selectMovement });
  if (existing) return replay(existing, actor, pair, hash);
  const [branch, product, stock] = await Promise.all([
    tx.branch.findUnique({ where: { id: pair.branchId }, select: { isActive: true } }),
    tx.product.findUnique({ where: { id: pair.productId }, select: { isActive: true } }),
    tx.branchStock.findUnique({ where: { branchId_productId: pair },
      select: { id: true, stockQuantity: true, updatedAt: true } }),
  ]);
  if (!branch) throw terminalError(404, "BRANCH_NOT_FOUND", "Cabang tidak ditemukan.");
  if (!product) throw terminalError(404, "PRODUCT_NOT_FOUND", "Produk tidak ditemukan.");
  if (!branch.isActive || !product.isActive) throw terminalError(409, "INVENTORY_INACTIVE",
    !branch.isActive ? "Cabang sudah nonaktif." : "Produk sudah nonaktif.");
  const expected = input.expected;
  if (Boolean(stock) !== Boolean(expected)) throw changed();
  if (!stock && input.operation !== "RESTOCK") throw terminalError(409, "STOCK_NOT_CONFIGURED",
    "Atur stok awal dengan operasi Tambah Stok.");
  if (stock) {
    const version = await tx.stockMovement.count({ where: { branchStockId: stock.id } });
    if (stock.id !== expected.id || stock.stockQuantity !== expected.quantity ||
      stock.updatedAt.toISOString() !== expected.updatedAt || version !== expected.auditVersion) throw changed();
  }
  const before = stock?.stockQuantity ?? 0;
  const after = calculate(before, input);
  let stockId;
  if (stock) {
    const updated = await tx.branchStock.updateMany({
      where: { id: stock.id, ...pair, stockQuantity: before, updatedAt: stock.updatedAt },
      data: { stockQuantity: after, updatedById: actor },
    });
    if (updated.count !== 1) throw changed();
    stockId = stock.id;
  } else {
    const created = await tx.branchStock.create({
      data: { ...pair, stockQuantity: after, updatedById: actor }, select: { id: true },
    });
    stockId = created.id;
  }
  const movement = await tx.stockMovement.create({
    data: {
      id: input.mutationKey, branchStockId: stockId, changedById: actor, orderId: null,
      movementType: input.operation, stockBefore: before, stockAfter: after, quantityChange: after - before,
      reason: input.reason, manualIntentHash: hash,
    },
    select: selectMovement,
  });
  return { movement: movementView(movement), replayed: false };
}

export async function applyStockMovement(actor, pair, input, db = prisma) {
  const hash = intentHash(actor, pair, input);
  let checkedUniqueConflict = false;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await db.$transaction((tx) => writeInside(tx, actor, pair, input, hash),
        { isolationLevel: "Serializable", timeout: 15000 });
    } catch (error) {
      if (error.code === "P2028") throw uncertain();
      if (error.code === "P2002") {
        checkedUniqueConflict = true;
        const existing = await db.stockMovement.findUnique({ where: { id: input.mutationKey }, select: selectMovement });
        if (existing) return replay(existing, actor, pair, hash);
        // Recheck the same snapshot on retry. A separate key can have configured the pair.
        if (attempt === 2) throw uncertain();
        continue;
      }
      if (error.code === "P2034") {
        if (attempt === 2) throw checkedUniqueConflict ? uncertain() : changed();
        continue;
      }
      throw error;
    }
  }
  throw uncertain();
}
