import { FulfillmentMethod, Prisma } from "@prisma/client";
import prisma from "../../lib/prisma.js";

const MAX_ORDER_AMOUNT = new Prisma.Decimal("9999999999.99"); // Order and OrderItem DECIMAL(12,2)

/** Read one snapshot for checkout validation. Order creation still needs transactional revalidation. */
export async function validateCheckout(input, db = prisma) {
  const { branchId, items } = input;
  const [branch, products] = await db.$transaction([
    db.branch.findFirst({
      where: { id: branchId, isActive: true },
      select: { id: true, code: true, name: true, address: true },
    }),
    db.product.findMany({
      where: { id: { in: items.map(({ productId }) => productId) } },
      select: {
        id: true, name: true, isActive: true, price: true,
        stocks: { where: { branchId }, select: { stockQuantity: true } },
      },
    }),
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  return buildCheckoutSnapshot(input, branch, products);
}

// Future transactional order creation can apply these checks to its own reads.
export function buildCheckoutSnapshot({ items, fulfillmentMethod }, branch, products) {
  if (!branch) {
    return { issues: [{ code: "BRANCH_UNAVAILABLE", message: "Cabang tidak tersedia. Pilih cabang aktif dari keranjang." }] };
  }

  const byId = new Map(products.map((product) => [product.id, product]));
  const issues = [];
  const validatedItems = [];
  let subtotal = new Prisma.Decimal(0);

  for (const { productId, quantity } of items) {
    const product = byId.get(productId);
    const item = { productId, productName: product?.name ?? null, requestedQuantity: quantity };
    const stock = product?.stocks[0]?.stockQuantity;
    if (!product?.isActive) {
      issues.push({ ...item, code: "PRODUCT_UNAVAILABLE", message: "Produk tidak tersedia untuk dipesan." });
    } else if (stock === undefined) {
      issues.push({ ...item, code: "INVENTORY_MISSING", message: "Inventori produk belum tersedia di cabang ini." });
    } else if (stock < quantity) {
      issues.push({
        ...item, code: "INSUFFICIENT_STOCK", availableQuantity: stock,
        message: "Stok cabang tidak mencukupi. Sesuaikan jumlah dari keranjang.",
      });
    } else {
      const lineSubtotal = product.price.mul(quantity);
      if (lineSubtotal.gt(MAX_ORDER_AMOUNT)) {
        issues.push({ ...item, code: "AMOUNT_LIMIT", message: "Subtotal produk melebihi batas. Sesuaikan jumlah dari keranjang." });
        continue;
      }
      subtotal = subtotal.plus(lineSubtotal);
      validatedItems.push({
        productId, productName: product.name, quantity,
        unitPrice: product.price.toFixed(2), lineSubtotal: lineSubtotal.toFixed(2),
      });
    }
  }

  if (subtotal.gt(MAX_ORDER_AMOUNT)) {
    issues.push({ code: "AMOUNT_LIMIT", message: "Subtotal pesanan melebihi batas. Sesuaikan isi keranjang." });
  }
  if (issues.length) return { issues };

  const pickup = fulfillmentMethod === FulfillmentMethod.SELF_PICKUP;
  return {
    snapshot: {
      validationStatus: "VALIDATED",
      branch,
      fulfillmentMethod,
      items: validatedItems,
      subtotal: subtotal.toFixed(2),
      shippingFee: pickup ? "0.00" : null,
      total: pickup ? subtotal.toFixed(2) : null,
    },
  };
}
