import { Prisma } from "@prisma/client";

// Order and OrderItem use DECIMAL(12,2).
export const MAX_ORDER_AMOUNT = new Prisma.Decimal("9999999999.99");
