import { Router } from "express";
import prisma from "../../lib/prisma.js";
import { guard, handle } from "./catalog.routes.js";

// Pesanan antar yang sudah dikonfirmasi dan punya titik koordinat tujuan.
const ACTIVE = ["CONFIRMED", "PROCESSING", "BATCH_ASSIGNED", "OUT_FOR_DELIVERY"];

export async function deliveryRoutePool(db = prisma) {
  const [branches, orders] = await Promise.all([
    db.branch.findMany({ where: { isActive: true },
      select: { id: true, name: true, address: true, latitude: true, longitude: true },
      orderBy: [{ name: "asc" }] }),
    db.order.findMany({
      where: { fulfillmentMethod: { in: ["DIRECT_DELIVERY", "BATCH_DELIVERY"] }, status: { in: ACTIVE },
        deliveryLatitude: { not: null }, deliveryLongitude: { not: null } },
      select: { id: true, orderCode: true, status: true, fulfillmentMethod: true, branchId: true,
        recipientName: true, recipientPhone: true, deliveryAddress: true, deliveryZone: true,
        deliveryLatitude: true, deliveryLongitude: true, requestedSlotStart: true, requestedSlotEnd: true },
      orderBy: [{ createdAt: "asc" }], take: 200,
    }),
  ]);
  return {
    branches: branches.map(b => ({ ...b, latitude: Number(b.latitude), longitude: Number(b.longitude) })),
    orders: orders.map(({ deliveryLatitude, deliveryLongitude, ...o }) => ({
      ...o, latitude: Number(deliveryLatitude), longitude: Number(deliveryLongitude) })),
  };
}

const router = Router();
router.get("/delivery-route", ...guard, handle(() => deliveryRoutePool()));
export default router;
