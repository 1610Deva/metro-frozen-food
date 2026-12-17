import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import prisma from "../../lib/prisma.js";
import { UNCATEGORIZED_ID, UNCATEGORIZED_NAME } from "../categories/system-category.js";

const selects = {
  products: {
    id: true, sku: true, name: true, categoryId: true, category: { select: { id: true, name: true } },
    description: true, price: true, imageUrl: true, weightGram: true, brand: true,
    isActive: true, lowStockThreshold: true, servingsPerPack: true, isLauk: true,
    aliases: true, recipeType: true, cartonQty: true, pricePostedAt: true, updatedAt: true,
  },
  categories: { id: true, name: true, _count: { select: { products: true } } },
  branches: {
    id: true, code: true, name: true, address: true, latitude: true, longitude: true,
    isActive: true, updatedAt: true, _count: { select: { stocks: true, orders: true, deliveryBatches: true } },
  },
};
const models = { products: "product", categories: "category", branches: "branch" };
const labels = { products: "Produk", categories: "Kategori", branches: "Cabang" };
const uniqueFields = { products: "sku", categories: "name", branches: "code" };
const orderSort = {
  name_asc: { name: "asc" }, name_desc: { name: "desc" },
  price_asc: { price: "asc" }, price_desc: { price: "desc" }, newest: { createdAt: "desc" },
};
const terminalOrders = ["COMPLETED", "CANCELLED", "REJECTED"];
const terminalBatches = ["COMPLETED", "CANCELLED"];

export class CatalogError extends Error {
  constructor(status, message, code, fields) {
    super(message);
    this.status = status;
    this.errors = { code, ...(fields && { fields }) };
  }
}

function serialize(resource, row) {
  if (resource === "products") return {
    ...row, isUncategorized: row.categoryId === UNCATEGORIZED_ID,
    price: row.price.toFixed(2), pricePostedAt: row.pricePostedAt?.toISOString().slice(0, 10) ?? null,
  };
  const { _count, ...item } = row;
  if (resource === "categories") return { ...item, productCount: _count.products, isSystem: row.id === UNCATEGORIZED_ID };
  return {
    ...item, latitude: row.latitude.toFixed(7), longitude: row.longitude.toFixed(7),
    canDelete: !_count.stocks && !_count.orders && !_count.deliveryBatches,
  };
}

function listWhere(resource, query) {
  const { search, status, categoryId } = query;
  const fields = resource === "products" ? ["name", "sku"] :
    resource === "branches" ? ["code", "name", "address"] : ["name"];
  const term = search.replace(/[\\%_]/g, "\\$&");
  return {
    ...(search && { OR: fields.map((field) => ({ [field]: { contains: term, mode: "insensitive" } })) }),
    ...(resource === "categories" && query.scope === "regular" && { id: { not: UNCATEGORIZED_ID } }),
    ...(status && status !== "all" && { isActive: status === "active" }),
    ...(categoryId && { categoryId: categoryId === "uncategorized" ? UNCATEGORIZED_ID : categoryId }),
  };
}

export function listCatalog(resource, query, db = prisma) {
  const { page, limit } = query;
  const where = listWhere(resource, query);
  const sorted = orderSort[query.sort] ?? orderSort.name_asc;
  const productCountDirection = query.sort === "products_desc" ? "desc" : query.sort === "products_asc" ? "asc" : null;
  const orderBy = resource === "categories" && productCountDirection
    ? [{ products: { _count: productCountDirection } }, { name: "asc" }, { id: "asc" }]
    : [sorted, { id: "asc" }];
  return db.$transaction(async (tx) => {
    const model = tx[models[resource]];
    const [total, rows] = await Promise.all([
      model.count({ where }),
      model.findMany({ where, select: selects[resource], orderBy,
        skip: (page - 1) * limit, take: limit }),
    ]);
    let summary;
    if (resource === "categories" && query.summary === "global") {
      const [regularCategories, totalProducts, uncategorizedProducts] = await Promise.all([
        tx.category.count({ where: { id: { not: UNCATEGORIZED_ID } } }),
        tx.product.count(),
        tx.product.count({ where: { categoryId: UNCATEGORIZED_ID } }),
      ]);
      summary = { regularCategories, totalProducts, uncategorizedProducts };
    } else if (resource !== "categories") {
      const groups = await model.groupBy({ by: ["isActive"], _count: { _all: true } });
      const active = groups.find((group) => group.isActive)?._count._all ?? 0;
      const inactive = groups.find((group) => !group.isActive)?._count._all ?? 0;
      summary = { total: active + inactive, active, inactive };
    }
    return { items: rows.map((row) => serialize(resource, row)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
      ...(summary && { summary }) };
  }, { isolationLevel: "RepeatableRead" });
}

function missing(resource) {
  return new CatalogError(404, `${labels[resource]} tidak ditemukan.`, "NOT_FOUND");
}

export async function getCatalogItem(resource, id, db = prisma) {
  const row = await db[models[resource]].findUnique({ where: { id }, select: selects[resource] });
  if (!row) throw missing(resource);
  return serialize(resource, row);
}

function branchInUse() {
  return new CatalogError(409,
    "Cabang memiliki stok, pesanan, atau batch. Gunakan penonaktifan jika memenuhi syarat.", "RESOURCE_IN_USE");
}

function protectCategory(id) {
  if (id === UNCATEGORIZED_ID) throw new CatalogError(409,
    "Kategori sistem Belum Dikategorikan tidak dapat diubah atau dihapus.", "SYSTEM_CATEGORY_PROTECTED");
}

function categoryChanged() {
  return new CatalogError(409, "Nama kategori atau daftar produk terdampak berubah. Tinjau ulang sebelum menghapus.",
    "CATEGORY_DELETE_CHANGED");
}

function fallbackConflict() {
  return new CatalogError(409, "Kategori sistem tidak dapat dibuat dengan identitas yang telah ditetapkan.",
    "SYSTEM_CATEGORY_CONFLICT");
}

async function categoryDeletionSnapshot(tx, id) {
  protectCategory(id);
  const category = await tx.category.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!category) throw missing("categories");
  const products = await tx.product.findMany({
    where: { categoryId: id }, orderBy: { id: "asc" }, select: { id: true },
  });
  const version = createHash("sha256").update(JSON.stringify([
    category.id, category.name, products.map((product) => product.id),
  ])).digest("hex");
  return { ...category, productCount: products.length, version };
}

export function previewCategoryDeletion(id, db = prisma) {
  return db.$transaction((tx) => categoryDeletionSnapshot(tx, id), { isolationLevel: "RepeatableRead" });
}

async function ensureFallbackCategory(tx) {
  const system = await tx.category.findUnique({ where: { id: UNCATEGORIZED_ID }, select: { name: true } });
  if (system) {
    if (system.name !== UNCATEGORIZED_NAME) throw fallbackConflict();
    return;
  }
  const conflicting = await tx.category.findFirst({
    where: { name: { equals: UNCATEGORIZED_NAME, mode: "insensitive" } }, select: { id: true },
  });
  if (conflicting) throw fallbackConflict();
  await tx.category.create({ data: { id: UNCATEGORIZED_ID, name: UNCATEGORIZED_NAME }, select: { id: true } });
}

async function deleteCategory(tx, id, version) {
  const snapshot = await categoryDeletionSnapshot(tx, id);
  if (snapshot.version !== version) throw categoryChanged();
  if (snapshot.productCount > 0) {
    await ensureFallbackCategory(tx);
    const moved = await tx.product.updateMany({
      where: { categoryId: id }, data: { categoryId: UNCATEGORIZED_ID },
    });
    if (moved.count !== snapshot.productCount) throw categoryChanged();
  }
  await tx.category.delete({ where: { id }, select: { id: true } });
  return { id, reassignedProductCount: snapshot.productCount };
}

async function ensureBranchCanDeactivate(tx, id) {
  const [order, batch] = await Promise.all([
    tx.order.findFirst({ where: { branchId: id, status: { notIn: terminalOrders } }, select: { id: true } }),
    tx.deliveryBatch.findFirst({ where: { branchId: id, status: { notIn: terminalBatches } }, select: { id: true } }),
  ]);
  if (order || batch) throw new CatalogError(409,
    "Cabang masih memiliki pesanan atau batch yang belum selesai.", "BRANCH_HAS_OPEN_WORK");
}

function categoryMissing() {
  return new CatalogError(409, "Kategori tidak tersedia.", "CATEGORY_UNAVAILABLE", { categoryId: "Pilih kategori yang tersedia." });
}

function productData(input, actor) {
  const { price, pricePostedAt, ...fields } = input;
  return {
    ...fields, updatedById: actor,
    ...(price !== undefined && { price: new Prisma.Decimal(price) }),
    ...(pricePostedAt !== undefined && { pricePostedAt: pricePostedAt ? new Date(pricePostedAt + "T00:00:00Z") : null }),
  };
}

export async function writeCatalog(resource, { method, id, input, actor }, db = prisma) {
  try {
    return await db.$transaction(async (tx) => {
      const model = tx[models[resource]];
      if (method === "DELETE") {
        if (resource === "categories") return deleteCategory(tx, id, input?.version);
        const row = await model.findUnique({ where: { id }, select: selects[resource] });
        if (!row) throw missing(resource);
        const item = serialize(resource, row);
        if (!item.canDelete) throw branchInUse();
        await model.delete({ where: { id }, select: { id: true } });
        return { id };
      }
      if (resource === "categories") {
        protectCategory(id);
        if (input.name?.toLowerCase() === UNCATEGORIZED_NAME.toLowerCase()) {
          throw new CatalogError(409, "Nama ini dikhususkan untuk kategori sistem.", "SYSTEM_CATEGORY_NAME_RESERVED",
            { name: "Gunakan nama kategori lain." });
        }
      }
      if (resource === "products" && input.categoryId !== undefined) {
        if (input.categoryId === UNCATEGORIZED_ID) {
          throw new CatalogError(409, "Pilih kategori produk selain kategori sistem.", "CATEGORY_UNAVAILABLE",
            { categoryId: "Pilih kategori reguler." });
        }
        const category = await tx.category.findUnique({ where: { id: input.categoryId }, select: { id: true } });
        if (!category) throw categoryMissing();
      }
      if (resource === "branches" && method === "PATCH" && input.isActive === false) {
        const branch = await model.findUnique({ where: { id }, select: { id: true } });
        if (!branch) throw missing(resource);
        // Serializable predicate reads pair with checkout's active-branch read and order insert.
        await ensureBranchCanDeactivate(tx, id);
      }
      const data = resource === "products" ? productData(input, actor) : input;
      const select = selects[resource];
      const row = method === "POST" ? await model.create({ data, select }) :
        await model.update({ where: { id }, data, select });
      return serialize(resource, row);
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    if (error.code === "P2002") {
      if (resource === "categories" && method === "DELETE") throw categoryChanged();
      const field = uniqueFields[resource];
      const label = { products: "SKU produk", categories: "Nama kategori", branches: "Kode cabang" }[resource];
      const message = label + " sudah digunakan. Masukkan nilai yang unik.";
      throw new CatalogError(409, message, "DUPLICATE", { [field]: message });
    }
    if (error.code === "P2003") {
      if (method !== "DELETE") throw categoryMissing();
      throw resource === "categories" ? categoryChanged() : branchInUse();
    }
    if (error.code === "P2025") throw missing(resource);
    if (error.code === "P2034") throw new CatalogError(409,
      "Data berubah saat diproses. Muat ulang sebelum mencoba kembali.", "CONCURRENT_CHANGE");
    if (error.code === "P2028") throw new CatalogError(503,
      "Perubahan belum dapat dipastikan. Periksa data terbaru.", "WRITE_OUTCOME_UNCERTAIN");
    throw error;
  }
}
