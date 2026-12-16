import prisma from "../../lib/prisma.js";
import { batchCandidates } from "./admin-batches.service.js";

const timezone = "Asia/Jakarta";
const dayLength = 24 * 60 * 60 * 1000;
const dateFormat = new Intl.DateTimeFormat("en", {
  timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
});

export function jakartaDay(now) {
  const parts = Object.fromEntries(dateFormat.formatToParts(now).map(({ type, value }) => [type, value]));
  const businessDate = `${parts.year}-${parts.month}-${parts.day}`;
  // Today's WIB midnight is UTC+07:00. WIB has no seasonal clock changes.
  const start = new Date(`${businessDate}T00:00:00+07:00`);
  return { businessDate, start, end: new Date(start.getTime() + dayLength) };
}

const branchSelect = { id: true, code: true, name: true };

export async function getAdminOverview(now = new Date(), db = prisma) {
  const { businessDate, start, end } = jakartaDay(now);
  const day = { gte: start, lt: end };
  const pending = { status: "PENDING" };
  return db.$transaction(async (tx) => {
    const [
      ordersToday, verifiedPayments, pendingOrders, withoutPayment, awaitingVerification,
      cashSubmitted, active, recentOrders, batches, candidates,
    ] = await Promise.all([
      tx.order.count({ where: { createdAt: day } }),
      tx.payment.aggregate({ where: { status: "PAID", verifiedAt: day }, _sum: { amount: true } }),
      tx.order.count({ where: pending }),
      tx.order.count({ where: { ...pending, payment: { is: null } } }),
      tx.order.count({ where: { ...pending, payment: { is: { status: "AWAITING_VERIFICATION" } } } }),
      tx.order.count({ where: { ...pending, payment: { is: { method: { in: ["COD", "PAY_AT_STORE"] } } } } }),
      tx.branch.count({ where: { isActive: true } }),
      tx.order.findMany({
        take: 5,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true, orderCode: true, createdAt: true, fulfillmentMethod: true, status: true,
          totalAmount: true, customer: { select: { name: true } },
          branch: { select: branchSelect }, payment: { select: { method: true, status: true } },
        },
      }),
      tx.deliveryBatch.findMany({
        take: 11,
        // Include every persisted slot overlapping [start, end), including overnight slots.
        where: { slotStart: { lt: end }, slotEnd: { gt: start } },
        orderBy: [{ slotStart: "asc" }, { id: "asc" }],
        select: {
          id: true, batchCode: true, zoneCode: true, slotStart: true, slotEnd: true, status: true,
          branch: { select: branchSelect }, _count: { select: { orders: true } },
        },
      }),
      batchCandidates(tx, undefined, now),
    ]);

    return {
      generatedAt: now.toISOString(), businessDate, timezone,
      metrics: {
        ordersToday,
        verifiedPaymentsToday: verifiedPayments._sum.amount?.toFixed(2) ?? "0.00",
        pendingOrders,
        pendingBreakdown: { withoutPayment, awaitingVerification, cashSubmitted },
        batchReady: candidates.enabled ? { count: candidates.count, reason: null }
          : { count: null, reason: "BATCH_ELIGIBILITY_UNAVAILABLE" },
      },
      branchSummary: { active },
      recentOrders: recentOrders.map(({ totalAmount, customer, ...order }) => ({
        ...order, customerName: customer.name, totalAmount: totalAmount.toFixed(2),
      })),
      dailyBatchSummary: {
        available: true,
        hasMore: batches.length > 10,
        batches: batches.slice(0, 10).map(({ _count, ...batch }) => ({
          ...batch, orderCount: _count.orders,
        })),
      },
    };
  }, { isolationLevel: "RepeatableRead" });
}
