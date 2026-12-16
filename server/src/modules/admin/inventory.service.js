import { Prisma } from "@prisma/client";
import prisma from "../../lib/prisma.js";
import { CatalogError } from "./catalog.service.js";

const branchSelect = { id: true, code: true, name: true, isActive: true };
const productSelect = {
  id: true, sku: true, name: true, imageUrl: true, isActive: true, lowStockThreshold: true,
  category: { select: { id: true, name: true } },
};
const stockSelect = { id: true, productId: true, branchId: true, stockQuantity: true, updatedAt: true };
const branchPageSize = 6;
const readOptions = { isolationLevel: "RepeatableRead" };
const pageMeta = (page, limit, total) => ({ page, limit, total, totalPages: Math.ceil(total / limit) });
const literalTerm = (term) => term.replace(/[\\%_]/g, "\\$&");

export function stockStatus(quantity, threshold) {
  if (quantity == null) return "NOT_CONFIGURED";
  if (quantity === 0) return "OUT_OF_STOCK";
  return quantity <= threshold ? "LOW_STOCK" : "IN_STOCK";
}

function stockView(branchId, stock, threshold) {
  return {
    branchId, id: stock?.id ?? null, quantity: stock?.stockQuantity ?? null,
    updatedAt: stock?.updatedAt ?? null, status: stockStatus(stock?.stockQuantity, threshold),
  };
}

const missingBranch = () => new CatalogError(404, "Cabang tidak ditemukan.", "BRANCH_NOT_FOUND");
const missingProduct = () => new CatalogError(404, "Produk tidak ditemukan.", "PRODUCT_NOT_FOUND");

export async function resolveInventoryBranch(slug, db = prisma) {
  // Match the legacy slug for active branches only. Never select an ambiguous match.
  const rows = await db.$queryRaw`
    SELECT id FROM branches
    WHERE is_active AND trim(BOTH '-' FROM regexp_replace(
      lower(regexp_replace(normalize(regexp_replace(name, ${"\\s*\\[DEMO\\]\\s*$"}, '', 'i'), NFD),
        ${"[\u0300-\u036f]"}, '', 'g')), '[^a-z0-9]+', '-', 'g')) = ${slug}
    LIMIT 2
  `;
  if (rows.length !== 1) throw missingBranch();
  return rows[0];
}

export async function getInventoryPair({ branchId, productId }, db = prisma) {
  return db.$transaction(async (tx) => {
    const [branch, product, stock] = await Promise.all([
      tx.branch.findUnique({ where: { id: branchId }, select: branchSelect }),
      tx.product.findUnique({ where: { id: productId }, select: productSelect }),
      tx.branchStock.findUnique({ where: { branchId_productId: { branchId, productId } }, select: stockSelect }),
    ]);
    if (!branch) throw missingBranch();
    if (!product) throw missingProduct();
    const auditVersion = stock ? await tx.stockMovement.count({ where: { branchStockId: stock.id } }) : null;
    return { branch, product, stock: { ...stockView(branchId, stock, product.lowStockThreshold), auditVersion } };
  }, readOptions);
}

function inventoryRows(query, branchIds) {
  const { search, categoryId, productStatus, stockStatus: status } = query;
  const term = "%" + literalTerm(search) + "%";
  const stockFilter = {
    NOT_CONFIGURED: Prisma.sql`configured < ${branchIds.length}`,
    OUT_OF_STOCK: Prisma.sql`empty_count > 0`,
    LOW_STOCK: Prisma.sql`low_count > 0`,
    IN_STOCK: Prisma.sql`in_stock > 0`,
  };
  return Prisma.sql`
    WITH candidates AS (
      SELECT id, name, low_stock_threshold AS threshold
      FROM products
      WHERE (${search} = '' OR name ILIKE ${term} OR sku ILIKE ${term})
        AND (${productStatus} = 'all' OR is_active = (${productStatus} = 'active'))
        ${categoryId ? Prisma.sql`AND category_id = ${categoryId}::uuid` : Prisma.empty}
    ), stock_totals AS (
      SELECT s.product_id, count(*) AS configured,
        count(*) FILTER (WHERE s.stock_quantity = 0) AS empty_count,
        count(*) FILTER (WHERE s.stock_quantity BETWEEN 1 AND p.threshold) AS low_count,
        count(*) FILTER (WHERE s.stock_quantity > p.threshold) AS in_stock,
        sum(s.stock_quantity) AS units
      FROM branch_stock s JOIN candidates p ON p.id = s.product_id
      WHERE ${branchIds.length
        ? Prisma.sql`s.branch_id IN (${Prisma.join(branchIds.map((id) => Prisma.sql`${id}::uuid`))})`
        : Prisma.sql`FALSE`}
      GROUP BY s.product_id
    ), inventory AS (
      SELECT p.id, p.name, coalesce(s.configured, 0) AS configured,
        coalesce(s.empty_count, 0) AS empty_count, coalesce(s.low_count, 0) AS low_count,
        coalesce(s.in_stock, 0) AS in_stock, coalesce(s.units, 0) AS units
      FROM candidates p LEFT JOIN stock_totals s ON s.product_id = p.id
    ), filtered AS (
      SELECT * FROM inventory WHERE ${stockFilter[status] ?? Prisma.sql`TRUE`}
    )`;
}

export async function listInventory(query, branchId = null, db = prisma) {
  return db.$transaction(async (tx) => {
    let branches, branchMeta;
    if (branchId) {
      const branch = await tx.branch.findUnique({ where: { id: branchId }, select: branchSelect });
      if (!branch) throw missingBranch();
      branches = [branch];
    } else {
      const branchPage = query.branchPage;
      const where = { isActive: true };
      branches = await tx.branch.findMany({
        where, select: branchSelect, orderBy: [{ name: "asc" }, { id: "asc" }],
        skip: (branchPage - 1) * branchPageSize, take: branchPageSize,
      });
      branchMeta = pageMeta(branchPage, branchPageSize, await tx.branch.count({ where }));
    }
    const branchIds = branches.map(({ id }) => id);
    const scope = inventoryRows(query, branchIds);
    const { page, limit } = query;
    const [stats] = await tx.$queryRaw`${scope}
      SELECT ARRAY(SELECT id::text FROM filtered ORDER BY name ASC, id ASC
          OFFSET ${(page - 1) * limit} LIMIT ${limit}) AS ids,
        count(*) AS products,
        coalesce(sum(configured), 0) AS configured,
        coalesce(sum(empty_count), 0) AS empty_count,
        coalesce(sum(low_count), 0) AS low_count,
        coalesce(sum(in_stock), 0) AS in_stock,
        coalesce(sum(units), 0)::text AS units
      FROM filtered`;
    const { ids } = stats;
    const [products, stocks] = ids.length ? await Promise.all([
      tx.product.findMany({ where: { id: { in: ids } }, select: productSelect }),
      tx.branchStock.findMany({ where: { branchId: { in: branchIds }, productId: { in: ids } }, select: stockSelect }),
    ]) : [[], []];
    const productsById = new Map(products.map((product) => [product.id, product]));
    const stocksByPair = new Map(stocks.map((stock) => [stock.branchId + ":" + stock.productId, stock]));
    const total = Number(stats.products);
    const pairs = total * branchIds.length;
    return {
      branches, ...(branchMeta && { branchMeta }),
      meta: pageMeta(page, limit, total),
      summary: {
        products: total, pairs, configured: Number(stats.configured),
        unconfigured: pairs - Number(stats.configured), outOfStock: Number(stats.empty_count),
        lowStock: Number(stats.low_count), inStock: Number(stats.in_stock), units: stats.units,
      },
      items: ids.map((id) => {
        const product = productsById.get(id);
        return { product, stocks: branchIds.map((branch) =>
          stockView(branch, stocksByPair.get(branch + ":" + id), product.lowStockThreshold)) };
      }),
    };
  }, readOptions);
}

export function businessDates(from, to) {
  const start = (date) => new Date(date + "T00:00:00+07:00").getTime();
  return {
    ...(from && { gte: new Date(start(from)) }),
    ...(to && { lt: new Date(start(to) + 86400000) }),
  };
}

const historySelect = {
  id: true, movementType: true, quantityChange: true, stockBefore: true, stockAfter: true,
  reason: true, createdAt: true,
  changedBy: { select: { name: true } },
  order: { select: { orderCode: true } },
  branchStock: { select: {
    branch: { select: branchSelect },
    product: { select: { id: true, name: true, sku: true, isActive: true } },
  } },
};

export async function listMovements(query, db = prisma) {
  const { search, branchId, productId, movementType, from, to, page, limit } = query;
  const contains = { contains: literalTerm(search), mode: "insensitive" };
  const where = {
    ...(branchId || productId || search ? { branchStock: {
      ...(branchId && { branchId }), ...(productId && { productId }),
      ...(search && { product: { OR: [{ name: contains }, { sku: contains }] } }),
    } } : {}),
    ...(movementType && { movementType }), ...(from || to ? { createdAt: businessDates(from, to) } : {}),
  };
  return db.$transaction(async (tx) => {
    const total = await tx.stockMovement.count({ where });
    const rows = await tx.stockMovement.findMany({
      where, select: historySelect, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * limit, take: limit,
    });
    return { meta: pageMeta(page, limit, total), items: rows.map(({ branchStock, changedBy, order, ...movement }) => ({
      ...movement, ...branchStock, actorName: changedBy?.name ?? null, orderCode: order?.orderCode ?? null,
    })) };
  }, readOptions);
}
