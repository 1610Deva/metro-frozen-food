import { isQuantity, isUuid } from "./cart-data";

export const METHODS = [
  {
    id: "SELF_PICKUP", label: "Ambil di Toko", icon: "store",
    description: "Ambil pesanan di cabang setelah dikonfirmasi.",
  },
  {
    id: "DIRECT_DELIVERY", label: "Pengiriman Langsung", icon: "truck",
    description: "Pesanan dikirim ke alamat tujuan tanpa digabung dengan pesanan lain.",
  },
  {
    id: "BATCH_DELIVERY", label: "Pengiriman Gabungan", icon: "box",
    description: "Pengiriman paling awal H+2. Admin menentukan jadwal setelah ada pesanan yang cocok. Jika hingga H+3 belum tergabung, admin perlu menindaklanjuti pesananmu.",
  },
];

export function checkoutBlockReason(cart) {
  if (!cart.canManageCart) return "Masuk dengan akun pelanggan untuk melanjutkan.";
  if (cart.cartItems.length === 0) return "Keranjang masih kosong.";
  if (cart.isRefreshing || cart.pending) return "Keranjang sedang diperiksa. Tunggu proses selesai.";
  if (!cart.cartBranch || cart.branchCompatibility !== "matched") {
    return "Cabang keranjang belum sesuai atau belum terverifikasi. Periksa cabang dari halaman keranjang.";
  }
  if (cart.cartItems.length > 100) return "Maksimal 100 jenis produk per validasi. Sesuaikan keranjang.";
  if (cart.validationStatus !== "ready") return "Periksa kembali produk dan stok dari halaman keranjang.";
  return "";
}

export function validCoordinates(coordinates) {
  return Number.isFinite(coordinates?.latitude) && Math.abs(coordinates.latitude) <= 90 &&
    Number.isFinite(coordinates?.longitude) && Math.abs(coordinates.longitude) <= 180;
}

export function checkoutRequest(draft, cart) {
  const { fulfillmentMethod } = draft;
  const body = {
    branchId: cart.branchId,
    items: cart.cartItems.map(({ productId, quantity }) => ({ productId, quantity })),
    fulfillmentMethod,
    recipientName: draft.recipientName.trim(),
    recipientPhone: draft.recipientPhone.trim(),
  };
  const fields = {};
  if (!isUuid(body.branchId)) fields.branchId = "Cabang keranjang tidak valid.";
  const productIds = new Set(body.items.map(({ productId }) => isUuid(productId) ? productId.toLowerCase() : productId));
  if (!body.items.length || body.items.length > 100 || productIds.size !== body.items.length ||
    body.items.some(({ productId, quantity }) => !isUuid(productId) || !isQuantity(quantity) || quantity > 2_147_483_647)) {
    fields.items = "Isi atau jumlah keranjang tidak valid. Periksa kembali keranjang.";
  }
  if (!METHODS.some(({ id }) => id === fulfillmentMethod)) fields.fulfillmentMethod = "Pilih metode pengiriman.";
  if (!body.recipientName || body.recipientName.length > 150) {
    fields.recipientName = "Isi nama penerima, maksimal 150 karakter.";
  }
  if (body.recipientPhone.length > 30 ||
    !/^\+?[0-9][0-9 ()-]*[0-9]$/.test(body.recipientPhone) ||
    !/^\d{7,15}$/.test(body.recipientPhone.replace(/[^0-9]/g, ""))) {
    fields.recipientPhone = "Masukkan nomor telepon dengan 7–15 digit dan awalan + jika diperlukan.";
  }
  if (fulfillmentMethod && fulfillmentMethod !== "SELF_PICKUP") {
    body.deliveryAddress = draft.deliveryAddress.trim();
    const area = draft.deliveryArea.trim();
    if (!body.deliveryAddress || body.deliveryAddress.length > 1000) {
      fields.deliveryAddress = "Isi alamat lengkap, maksimal 1.000 karakter.";
    }
    if (area) body.deliveryArea = area;
    if (area.length > 80 || (!area && fulfillmentMethod === "BATCH_DELIVERY")) {
      fields.deliveryArea = "Isi area tujuan, maksimal 80 karakter.";
    }
    if (draft.coordinates) {
      if (validCoordinates(draft.coordinates)) body.coordinates = draft.coordinates;
      else fields.coordinates = "Lokasi perangkat tidak valid. Hapus titik lokasi dan isi alamat secara manual.";
    }
  }
  return { body, fields };
}
