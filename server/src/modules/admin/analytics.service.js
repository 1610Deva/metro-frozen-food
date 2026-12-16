import { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "../../lib/prisma.js";
import { jakartaDay } from "./admin-overview.service.js";
import { CatalogError } from "./catalog.service.js";
import { uuid } from "./inventory.validation.js";

const day = 86_400_000;
const date = z.iso.date().refine(value => !value.startsWith("0000"));
export const analyticsQuery = z.strictObject({
  from: date.optional(), to: date.optional(), branchId: uuid.optional(),
}).refine(({ from, to }) => (!from && !to) ||
  (from && to && from <= to && Date.parse(to) - Date.parse(from) < 90 * day), {
  path: ["to"], message: "Pilih tanggal awal dan akhir berurutan, maksimal 90 hari.",
});

export function reportPeriod({ from, to }, now) {
  const today = jakartaDay(now);
  const start = from ? new Date(from + "T00:00:00+07:00") : new Date(today.start.getTime() - 29 * day);
  const end = to ? new Date(Date.parse(to + "T00:00:00+07:00") + day) : today.end;
  const dates = Array.from({ length: (end - start) / day }, (_, i) =>
    jakartaDay(new Date(start.getTime() + i * day)).businessDate);
  return { start, end, dates };
}

const zero = new Prisma.Decimal(0);

export function paymentSummary(dates, rows) {
  const byDate = new Map(rows.map(row => [row.date, row]));
  let verified = zero;
  let paidOrders = 0;
  const trend = dates.map(date => {
    const row = byDate.get(date);
    const amount = row?.amount ?? zero;
    verified = verified.plus(amount);
    paidOrders += Number(row?.count ?? 0);
    return { date, amount: amount.toFixed(2) };
  });
  return {
    trend, paidOrders, verified: verified.toFixed(2),
    average: paidOrders ? verified.div(paidOrders).toFixed(2) : null,
  };
}

export function batchSummary(rows, groupedOrders) {
  let total = 0, missing = false, separate = zero, combined = zero;
  const statuses = {};
  for (const row of rows) {
    const count = row._count._all;
    total += count;
    statuses[row.status] = count;
    if (row.status === "CANCELLED") continue;
    if (row._count.estimatedCost !== count || row._count.separateEstimatedCost !== count) {
      missing = true;
      continue;
    }
    separate = separate.plus(row._sum.separateEstimatedCost);
    combined = combined.plus(row._sum.estimatedCost);
  }
  const eligible = total - (statuses.CANCELLED ?? 0);
  const savings = separate.minus(combined);
  return {
    total, statuses, eligible, groupedOrders,
    unavailable: !eligible ? "NO_BATCHES" : missing ? "INCOMPLETE_COSTS" : null,
    estimates: eligible && !missing ? {
      separate: separate.toFixed(2), combined: combined.toFixed(2), savings: savings.toFixed(2),
      percent: separate.gt(0) ? savings.times(100).div(separate).toFixed(2) : null,
    } : null,
  };
}

async function inventorySnapshot(tx, branchId) {
  // Match the active inventory view. Missing pairs have no branch_stock row.
  const scope = branchId ? Prisma.sql`AND b.id = ${branchId}::uuid` : Prisma.empty;
  const [counts] = await tx.$queryRaw`
    SELECT count(*) FILTER (WHERE s.stock_quantity = 0) AS empty,
      count(*) FILTER (WHERE s.stock_quantity BETWEEN 1 AND p.low_stock_threshold) AS low,
      (SELECT count(*) FROM products WHERE is_active) *
      (SELECT count(*) FROM branches b WHERE b.is_active ${scope}) - count(*) AS unconfigured
    FROM branch_stock s JOIN products p ON p.id = s.product_id JOIN branches b ON b.id = s.branch_id
    WHERE p.is_active AND b.is_active ${scope}`;
  const items = await tx.$queryRaw`
    SELECT p.name, b.name AS branch, b.id AS "branchId", s.stock_quantity AS quantity, p.low_stock_threshold AS threshold
    FROM branch_stock s JOIN products p ON p.id = s.product_id JOIN branches b ON b.id = s.branch_id
    WHERE p.is_active AND b.is_active ${scope} AND s.stock_quantity BETWEEN 1 AND p.low_stock_threshold
    ORDER BY s.stock_quantity, p.name, b.code, p.id LIMIT 5`;
  return {
    lowStock: Number(counts.low), outOfStock: Number(counts.empty),
    unconfigured: Number(counts.unconfigured), items,
  };
}

export async function getAnalytics(query, now = new Date(), db = prisma) {
  const { branchId } = query;
  const { start, end, dates } = reportPeriod(query, now);
  const period = { gte: start, lt: end };
  const created = { createdAt: period, ...(branchId && { branchId }) };
  const scope = branchId ? Prisma.sql`AND o.branch_id = ${branchId}::uuid` : Prisma.empty;
  // Payment.orderId is unique. Use the same cohort for the chart, ranking and branch amounts.
  const paid = Prisma.sql`
    FROM payments p JOIN orders o ON o.id = p.order_id
    WHERE p.status = 'PAID' AND p.verified_at >= ${start} AND p.verified_at < ${end}
      AND o.status NOT IN ('CANCELLED','REJECTED') ${scope}`;

  return db.$transaction(async tx => {
    const branch = branchId ? await tx.branch.findUnique({
      where: { id: branchId }, select: { id: true, name: true, code: true, isActive: true },
    }) : null;
    if (branchId && !branch) throw new CatalogError(404, "Cabang tidak ditemukan.", "BRANCH_NOT_FOUND");

    const orders = await tx.order.groupBy({
      by: ["status", "fulfillmentMethod"], where: created, _count: { _all: true },
    });
    const statuses = {}, fulfillment = {};
    let total = 0;
    for (const { status, fulfillmentMethod, _count } of orders) {
      total += _count._all;
      statuses[status] = (statuses[status] ?? 0) + _count._all;
      fulfillment[fulfillmentMethod] = (fulfillment[fulfillmentMethod] ?? 0) + _count._all;
    }

    const daily = await tx.$queryRaw`
      SELECT to_char(p.verified_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS date,
        sum(p.amount) AS amount, count(*) AS count ${paid} GROUP BY 1`;
    const products = await tx.$queryRaw`
      WITH sales AS (SELECT o.id, o.created_at ${paid})
      SELECT (array_agg(i.product_name_snapshot ORDER BY s.created_at DESC, i.order_id DESC))[1] AS name,
        sum(i.quantity) AS units, sum(i.subtotal) AS amount
      FROM sales s JOIN order_items i ON i.order_id = s.id
      GROUP BY i.product_id ORDER BY units DESC, amount DESC, i.product_id LIMIT 5`;

    // Aggregate each date basis separately to avoid multiplying amounts by the order count.
    const branches = await tx.$queryRaw`
      WITH volume AS (
        SELECT o.branch_id, count(*) AS orders, count(*) FILTER (WHERE o.status = 'COMPLETED') AS completed
        FROM orders o WHERE o.created_at >= ${start} AND o.created_at < ${end} ${scope} GROUP BY o.branch_id
      ), receipts AS (
        SELECT o.branch_id, sum(p.amount) AS verified ${paid} GROUP BY o.branch_id
      )
      SELECT b.name, b.code, b.id, coalesce(v.orders, 0) AS orders, coalesce(v.completed, 0) AS completed,
        coalesce(r.verified, 0) AS verified
      FROM branches b LEFT JOIN volume v ON v.branch_id = b.id LEFT JOIN receipts r ON r.branch_id = b.id
      WHERE v.branch_id IS NOT NULL OR r.branch_id IS NOT NULL
      ORDER BY verified DESC, orders DESC, b.code LIMIT 10`;

    const batches = await tx.deliveryBatch.groupBy({
      by: ["status"], where: created,
      _count: { _all: true, estimatedCost: true, separateEstimatedCost: true },
      _sum: { estimatedCost: true, separateEstimatedCost: true },
    });
    // Each order has a single nullable batchId. Count by batch creation, irrespective of order date.
    const groupedOrders = await tx.order.count({
      where: { batch: { is: { ...created, status: { not: "CANCELLED" } } } },
    });
    const inventory = branch && !branch.isActive ? null : await inventorySnapshot(tx, branchId);

    return {
      generatedAt: now.toISOString(), timezone: "Asia/Jakarta", from: dates[0], to: dates.at(-1), branch,
      orders: { total, completed: statuses.COMPLETED ?? 0, statuses, fulfillment },
      payments: paymentSummary(dates, daily),
      products: products.map(row => ({ name: row.name, units: Number(row.units), amount: row.amount.toFixed(2) })),
      branches: branches.map(row => ({
        id: row.id, name: row.name, code: row.code, orders: Number(row.orders), completed: Number(row.completed),
        verified: row.verified.toFixed(2),
      })),
      batches: batchSummary(batches, groupedOrders), inventory,
    };
  }, { isolationLevel: "RepeatableRead" });
}
