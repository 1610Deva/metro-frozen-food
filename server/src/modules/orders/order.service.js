import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import prisma from "../../lib/prisma.js";
import { buildCheckoutSnapshot, checkoutReads } from "../checkout/checkout.service.js";
import { buildShippingQuote } from "../checkout/shipping-quote.service.js";
import { checkoutSlot, customerSchedule } from "../../config/batch-policy.js";
import { checkDestinationDistrict } from "../../config/destination-districts.js";
import { byProductId, canonicalQuote, creationNote, currentQuote, INTENT_NOTE_PREFIX } from "./order-intent.js";

export class OrderError extends Error {
  constructor(status, code, message, details = {}) {
    super(message);
    this.status = status;
    this.details = { code, ...details };
  }
}

class RolledBackOrderConflict extends OrderError {
  constructor(code, message, details) {
    super(409, code, message, details);
  }
}

const publicSelect = {
  id: true, orderCode: true, createdAt: true, status: true, fulfillmentMethod: true,
  subtotal: true, shippingFee: true, totalAmount: true,
  branch: { select: { id: true, code: true, name: true } },
  items: {
    orderBy: { productId: "asc" },
    select: { productId: true, productNameSnapshot: true, quantity: true, unitPrice: true, subtotal: true },
  },
};

function publicOrder({ id, orderCode, createdAt, status, fulfillmentMethod, subtotal, shippingFee, totalAmount, branch, items }) {
  return {
    id, orderCode, createdAt, status, fulfillmentMethod, branch,
    subtotal: subtotal.toFixed(2), shippingFee: shippingFee.toFixed(2), totalAmount: totalAmount.toFixed(2),
    items: items.map(({ productId, productNameSnapshot, quantity, unitPrice, subtotal: lineSubtotal }) => ({
      productId, productName: productNameSnapshot, quantity,
      unitPrice: unitPrice.toFixed(2), lineSubtotal: lineSubtotal.toFixed(2),
    })),
  };
}

const ownedKey = (customerId, checkoutKey) => ({ customerId_checkoutKey: { customerId, checkoutKey } });

export async function findOwnedOrder(customerId, checkoutKey, db = prisma) {
  const order = await db.order.findUnique({ where: ownedKey(customerId, checkoutKey), select: publicSelect });
  return order ? publicOrder(order) : null;
}

export async function findOwnedOrderById(customerId, orderId, db = prisma) {
  const order = await db.order.findUnique({
    where: { id: orderId, customerId },
    select: { ...publicSelect, recipientName: true, deliveryAddress: true,
      batch: { select: { status: true, slotStart: true, slotEnd: true } },
      payment: { select: { status: true } },
      deliveryZone: true, requestedSlotStart: true, requestedSlotEnd: true },
  });
  if (!order) return null;
  return {
    ...publicOrder(order),
    ...customerSchedule(order),
    recipientName: order.recipientName,
    deliveryAddress: order.fulfillmentMethod === "SELF_PICKUP" ? undefined : order.deliveryAddress,
    ...(order.fulfillmentMethod === "BATCH_DELIVERY" && order.requestedSlotStart && order.requestedSlotEnd && {
      batchSlot: { zoneCode: order.deliveryZone, slotStart: order.requestedSlotStart, slotEnd: order.requestedSlotEnd },
    }),
  };
}

function inventoryConflict(issues) {
  return new RolledBackOrderConflict("CHECKOUT_CONFLICT", "Pesanan belum dapat dibuat. Periksa kembali keranjang.", { issues });
}

async function createInside(tx, customerId, request, note, { env, makeOrderCode }) {
  const { input, checkoutKey, acceptedQuote } = request;
  const persisted = await tx.order.findUnique({
    where: ownedKey(customerId, checkoutKey),
    select: {
      ...publicSelect,
      statusHistory: {
        where: { previousStatus: null, newStatus: "PENDING", changeNote: { startsWith: INTENT_NOTE_PREFIX } },
        select: { changeNote: true },
        take: 2,
      },
    },
  });
  if (persisted) {
    if (persisted.statusHistory.length !== 1 || persisted.statusHistory[0].changeNote !== note) {
      throw new OrderError(409, "IDEMPOTENCY_MISMATCH",
        "Kunci ini sudah digunakan untuk pesanan lain atau data awalnya tidak dapat diverifikasi. Periksa status pesanan asli.");
    }
    return { order: publicOrder(persisted), replayed: true };
  }

  const district = checkDestinationDistrict(input, env);
  if (district.unavailable) {
    throw new OrderError(503, "DESTINATION_DISTRICTS_UNAVAILABLE", "Daftar kecamatan belum tersedia.");
  }
  if (district.fields) {
    throw new RolledBackOrderConflict("DESTINATION_DISTRICT_INVALID",
      "Kecamatan tujuan berubah. Pilih kecamatan dari daftar dan tinjau kuotasi baru.", { fields: district.fields });
  }

  const now = new Date();
  if (input.fulfillmentMethod === "BATCH_DELIVERY" && !checkoutSlot(input, now, env)) {
    throw new RolledBackOrderConflict("BATCH_POLICY_UNAVAILABLE",
      "Pesanan gabungan belum bisa dibuat. Zona dan jadwal pengiriman belum tersedia. Pilih metode lain dan tinjau kuotasi baru.");
  }

  const [branch, products] = await Promise.all(checkoutReads(input, tx));
  const validation = buildCheckoutSnapshot(input, branch, products);
  if (validation.issues) throw inventoryConflict(validation.issues);
  const quote = buildShippingQuote(input, validation.snapshot, { env, now });
  if (quote.issues) throw inventoryConflict(quote.issues);
  if (quote.unavailable) {
    throw new OrderError(503, "SHIPPING_POLICY_UNAVAILABLE",
      "Tarif pengiriman belum tersedia. Periksa kembali kuotasi atau pilih Ambil di Toko.",
      { shippingPolicy: quote.unavailable });
  }

  const { snapshot } = quote;
  const slot = snapshot.quote.batchSlot;
  const authoritative = currentQuote(snapshot);
  if (JSON.stringify(canonicalQuote(acceptedQuote)) !== JSON.stringify(authoritative)) {
    throw new RolledBackOrderConflict("QUOTE_CHANGED",
      "Harga atau tarif berubah. Hitung dan tinjau kuotasi terbaru sebelum membuat pesanan.",
      { currentQuote: authoritative });
  }

  const lines = [...snapshot.items].sort(byProductId);
  const order = await tx.order.create({
    data: {
      customerId, checkoutKey, branchId: input.branchId, orderCode: makeOrderCode(),
      fulfillmentMethod: input.fulfillmentMethod, status: "PENDING",
      ...(slot && { createdAt: now, deliveryZone: slot.zoneCode,
        requestedSlotStart: slot.slotStart, requestedSlotEnd: slot.slotEnd }),
      recipientName: input.recipientName, recipientPhone: input.recipientPhone,
      deliveryAddress: input.deliveryAddress ?? null,
      deliveryLatitude: input.coordinates ? new Prisma.Decimal(input.coordinates.latitude) : null,
      deliveryLongitude: input.coordinates ? new Prisma.Decimal(input.coordinates.longitude) : null,
      subtotal: snapshot.subtotal, shippingFee: snapshot.shippingFee, totalAmount: snapshot.total,
      items: { create: lines.map(({ productId, productName, quantity, unitPrice, lineSubtotal }) => ({
        productId, productNameSnapshot: productName, quantity, unitPrice, subtotal: lineSubtotal,
      })) },
    },
    select: publicSelect,
  });

  const stockByProduct = new Map(products.map((product) => [product.id, product.stocks[0]]));
  const movements = [];
  for (const { productId, productName, quantity } of lines) {
    const { id, stockQuantity: stockBefore } = stockByProduct.get(productId);
    const updated = await tx.branchStock.updateMany({
      where: { id, branchId: input.branchId, productId, stockQuantity: { equals: stockBefore, gte: quantity } },
      data: { stockQuantity: { decrement: quantity }, updatedById: customerId },
    });
    if (updated.count !== 1) {
      throw inventoryConflict([{ code: "STOCK_CHANGED", productId, productName, requestedQuantity: quantity,
        message: "Stok berubah saat pesanan diproses. Periksa kembali keranjang." }]);
    }
    movements.push({
      branchStockId: id, orderId: order.id, changedById: customerId, movementType: "SALE",
      quantityChange: -quantity, stockBefore, stockAfter: stockBefore - quantity, reason: "Pesanan dibuat.",
    });
  }

  await tx.stockMovement.createMany({ data: movements });
  await tx.orderStatusHistory.create({
    data: { orderId: order.id, changedById: customerId, previousStatus: null, newStatus: "PENDING", changeNote: note },
  });
  return { order: publicOrder(order), replayed: false };
}

function uniqueOrderConflict(error) {
  if (error.code !== "P2002") return null;
  const target = error.meta?.target;
  const columns = Array.isArray(target)
    ? target.map((column) => column.replaceAll("_", "").toLowerCase()).sort().join(",")
    : target;
  if (columns === "checkoutkey,customerid" || columns === "orders_customer_id_checkout_key_key") return "checkoutKey";
  if (columns === "ordercode" || columns === "orders_order_code_key") return "orderCode";
  return null;
}

export async function createOrder(customerId, request, {
  db = prisma, env, makeOrderCode = () => "MF-" + randomBytes(12).toString("hex").toUpperCase(),
} = {}) {
  const note = creationNote(request);
  const attempts = 3;
  let checkoutKeyCollision = false;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await db.$transaction(
        (tx) => createInside(tx, customerId, request, note, { env, makeOrderCode }),
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 15_000 },
      );
    } catch (error) {
      if (error instanceof RolledBackOrderConflict) {
        // Prisma has rejected the transaction. A prior collision can still indicate a separate submission.
        if (!checkoutKeyCollision) error.details.outcome = "REJECTED_NO_ORDER";
        throw error;
      }
      if (error.code === "P2028") break;
      const collision = uniqueOrderConflict(error);
      if (collision === "checkoutKey") checkoutKeyCollision = true;
      if (error.code !== "P2034" && !collision) throw error;
    }
  }
  throw new OrderError(503, "ORDER_RETRY_REQUIRED",
    "Pesanan belum dapat dipastikan. Periksa status menggunakan kunci checkout yang sama.");
}
