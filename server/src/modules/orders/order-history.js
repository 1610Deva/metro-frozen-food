import { FulfillmentMethod, OrderStatus, PaymentStatus } from "@prisma/client";
import { z } from "zod";
import prisma from "../../lib/prisma.js";
import { canChoosePayment, paymentWindow } from "./payment.service.js";
import { customerSchedule } from "../../config/batch-policy.js";

const positiveInteger = (max) => z.string().regex(/^[1-9][0-9]*$/).transform(Number)
  .pipe(z.number().int().max(max));
export const historyQuery = z.strictObject({
  page: positiveInteger(1_000_000).optional(),
  limit: positiveInteger(50).optional(),
  status: z.enum(OrderStatus).optional(),
  paymentStatus: z.enum([...Object.values(PaymentStatus), "NONE"]).optional(),
  fulfillmentMethod: z.enum(FulfillmentMethod).optional(),
  category: z.enum(["awaiting-payment", "processing", "completed", "cancelled"]).optional(),
  search: z.string().trim().max(100).optional(),
});

const cancelled = ["CANCELLED", "REJECTED"];
export async function listOwnedOrders(customerId, filters, db = prisma) {
  const eligible = {
    status: "PENDING", AND: [paymentWindow()],
    OR: [{ payment: { is: null } }, { payment: { is: { method: "BANK_TRANSFER", status: "REJECTED" } } }],
  };
  const categories = {
    "awaiting-payment": eligible,
    processing: { status: { notIn: ["COMPLETED", ...cancelled] }, NOT: eligible },
    completed: { status: "COMPLETED" },
    cancelled: { status: { in: cancelled } },
  };
  const { page = 1, limit = 10, search, category, status, paymentStatus, fulfillmentMethod } = filters;
  const where = { customerId, AND: [
    category && categories[category],
    status && { status },
    fulfillmentMethod && { fulfillmentMethod },
    paymentStatus && { payment: { is: paymentStatus === "NONE" ? null : { status: paymentStatus } } },
    search && { orderCode: { contains: search.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } },
  ].filter(Boolean) };

  return db.$transaction(async tx => {
    const [total, orders] = await Promise.all([
      tx.order.count({ where }),
      tx.order.findMany({
        where, skip: (page - 1) * limit, take: limit,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true, orderCode: true, createdAt: true, status: true, fulfillmentMethod: true,
          deliveryZone: true, requestedSlotStart: true, requestedSlotEnd: true,
          batch: { select: { status: true, slotStart: true, slotEnd: true } },
          subtotal: true, shippingFee: true, totalAmount: true,
          branch: { select: { id: true, code: true, name: true } },
          payment: { select: { method: true, status: true, amount: true } },
          _count: { select: { items: true } },
          items: { take: 2, orderBy: { productId: "asc" }, select: {
            productId: true, productNameSnapshot: true, quantity: true, unitPrice: true,
          } },
        },
      }),
    ]);
    const quantities = orders.length ? await tx.orderItem.groupBy({
      by: ["orderId"], where: { orderId: { in: orders.map(order => order.id) } },
      _sum: { quantity: true },
    }) : [];
    const byOrder = new Map(quantities.map(row => [row.orderId, row._sum.quantity]));
    return {
      orders: orders.map(({ items, _count, subtotal, shippingFee, totalAmount, payment,
        deliveryZone, requestedSlotStart, requestedSlotEnd, batch, ...order }) => ({
        ...customerSchedule({ ...order, payment, deliveryZone, batch }),
        ...order, subtotal: subtotal.toFixed(2), shippingFee: shippingFee.toFixed(2), totalAmount: totalAmount.toFixed(2),
        items: items.map(({ productNameSnapshot, unitPrice, ...item }) => ({
          ...item, productName: productNameSnapshot, unitPrice: unitPrice.toFixed(2),
        })),
        distinctItems: _count.items, quantity: byOrder.get(order.id) ?? 0,
        payment: payment ? { method: payment.method, status: payment.status } : null,
        canResumePayment: canChoosePayment({ ...order, payment, branchId: order.branch.id,
          deliveryZone, requestedSlotStart, requestedSlotEnd }),
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }, { isolationLevel: "RepeatableRead" });
}

export async function ownedStatusHistory(customerId, id, db = prisma) {
  const order = await db.order.findUnique({
    where: { id, customerId },
    select: { statusHistory: {
      orderBy: [{ changedAt: "asc" }, { id: "asc" }],
      select: { previousStatus: true, newStatus: true, changedAt: true },
    } },
  });
  return order?.statusHistory ?? null;
}
