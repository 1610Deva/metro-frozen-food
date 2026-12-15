import { Prisma } from "@prisma/client";
import prisma from "../../lib/prisma.js";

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
    ...row, price: row.price.toFixed(2), pricePostedAt: row.pricePostedAt?.toISOString().slice(0, 10) ?? null,
  };
  const { _count, ...item } = row;
  if (resource === "categories") return { ...item, productCount: _count.products };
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
    ...(status && status !== "all" && { isActive: status === "active" }),
    ...(categoryId && { categoryId }),
  };
}

export function listCatalog(resource, query, db = prisma) {
  const { page, limit } = query;
  const where = listWhere(resource, query);
  const sorted = orderSort[query.sort] ?? orderSort.name_asc;
  return db.$transaction(async (tx) => {
    const model = tx[models[resource]];
    const [total, rows] = await Promise.all([
      model.count({ where }),
      model.findMany({ where, select: selects[resource], orderBy: [sorted, { id: "asc" }],
        skip: (page - 1) * limit, take: limit }),
    ]);
    let summary;
    if (resource !== "categories") {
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

function inUse(resource) {
  const message = resource === "categories"
    ? "Kategori masih dipakai produk, termasuk produk nonaktif."
    : "Cabang memiliki stok, pesanan, atau batch. Gunakan penonaktifan jika memenuhi syarat.";
  return new CatalogError(409, message, "RESOURCE_IN_USE");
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
        const row = await model.findUnique({ where: { id }, select: selects[resource] });
        if (!row) throw missing(resource);
        const item = serialize(resource, row);
        if (resource === "categories" ? item.productCount > 0 : !item.canDelete) throw inUse(resource);
        await model.delete({ where: { id }, select: { id: true } });
        return { id };
      }
      if (resource === "products" && input.categoryId !== undefined) {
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
      const field = uniqueFields[resource];
      const label = { products: "SKU produk", categories: "Nama kategori", branches: "Kode cabang" }[resource];
      const message = label + " sudah digunakan. Masukkan nilai yang unik.";
      throw new CatalogError(409, message, "DUPLICATE", { [field]: message });
    }
    if (error.code === "P2003") throw method === "DELETE" ? inUse(resource) : categoryMissing();
    if (error.code === "P2025") throw missing(resource);
    if (error.code === "P2034") throw new CatalogError(409,
      "Data berubah saat diproses. Muat ulang sebelum mencoba kembali.", "CONCURRENT_CHANGE");
    if (error.code === "P2028") throw new CatalogError(503,
      "Perubahan belum dapat dipastikan. Periksa data terbaru.", "WRITE_OUTCOME_UNCERTAIN");
    throw error;
  }
}
