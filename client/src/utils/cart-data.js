import { getProductAvailability, getProductById } from "../services/product.service";

const STORAGE_PREFIX = "metro-food-cart-v2:";
const CART_VERSION = 2;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const isUuid = (value) => typeof value === "string" && UUID.test(value);
export const isQuantity = (value) => Number.isSafeInteger(value) && value > 0;

export const emptyCart = () => ({ version: CART_VERSION, branchId: null, items: [] });

export function readCart(ownerId, { requireStorage = false } = {}) {
  const empty = emptyCart();
  if (!ownerId) return empty;
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_PREFIX + ownerId) ?? "null");
    if (saved === null) return empty;
    if (saved?.version !== CART_VERSION || !Array.isArray(saved.items)) {
      if (requireStorage) throw new Error("Keranjang tersimpan tidak dapat dibaca.");
      return empty;
    }
    const quantities = new Map();
    for (const line of saved.items) {
      if (!isUuid(line?.productId) || !isQuantity(line.quantity)) continue;
      const id = line.productId.toLowerCase();
      const quantity = (quantities.get(id) ?? 0) + line.quantity;
      if (isQuantity(quantity)) quantities.set(id, quantity);
    }
    const items = Array.from(quantities, ([productId, quantity]) => ({ productId, quantity }));
    return {
      version: CART_VERSION,
      branchId: items.length && isUuid(saved.branchId) ? saved.branchId.toLowerCase() : null,
      items,
      ...(isUuid(saved.reconciledCheckoutKey) ? { reconciledCheckoutKey: saved.reconciledCheckoutKey } : {}),
    };
  } catch (error) {
    if (requireStorage) throw error;
    return empty;
  }
}

export function saveCart(ownerId, cart) {
  if (!ownerId) return false;
  try {
    window.localStorage.setItem(STORAGE_PREFIX + ownerId, JSON.stringify(cart));
    return true;
  } catch {
    // Storage can be unavailable while in-memory shopping remains usable.
    return false;
  }
}

export async function loadAvailability(productId, signal) {
  const data = await getProductAvailability(productId, { signal });
  if (data?.productId !== productId || !Array.isArray(data.branches) ||
    data.branches.some((entry) => !isUuid(entry?.branch?.id))) {
    throw new Error("Informasi stok cabang tidak dapat dibaca.");
  }
  return data.branches;
}

export function inventoryAt(availability, branchId) {
  const row = availability?.find(({ branch }) => branch.id === branchId);
  if (row?.stockStatus === "IN_STOCK" && row.isAvailable === true && isQuantity(row.stockQuantity)) {
    return { status: "IN_STOCK", quantity: row.stockQuantity };
  }
  if (row?.stockStatus === "OUT_OF_STOCK" && row.stockQuantity === 0) {
    return { status: "OUT_OF_STOCK", quantity: 0 };
  }
  if (row?.stockStatus === "NOT_CONFIGURED" && row.stockQuantity === null) {
    return { status: "NOT_CONFIGURED", quantity: null };
  }
  return { status: "UNKNOWN", quantity: null };
}

export async function readCartProduct(productId, signal) {
  const [detail, stock] = await Promise.allSettled([
    getProductById(productId, { signal }),
    loadAvailability(productId, signal),
  ]);
  const product = detail.status === "fulfilled" && detail.value?.id === productId
    ? detail.value
    : null;
  const inactive = [detail, stock].some((result) =>
    result.status === "rejected" && result.reason?.status === 404,
  );
  return {
    product,
    status: inactive ? "inactive" : product && stock.status === "fulfilled" ? "ready" : "error",
    availability: stock.status === "fulfilled" ? stock.value : null,
  };
}

export function stockIssue(record, inventory, requested) {
  if (record?.status === "inactive") return "produk tidak aktif atau tidak ditemukan";
  if (record?.status !== "ready") return "data produk atau stok belum dapat diverifikasi";
  if (inventory.status === "NOT_CONFIGURED") return "stok cabang belum dikonfigurasi";
  if (inventory.quantity === null) return "stok cabang belum diketahui";
  if (inventory.quantity < requested) return `stok tersedia ${inventory.quantity} unit`;
  return "";
}
