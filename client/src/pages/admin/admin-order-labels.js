import { branchLabel } from "../../utils/branch-display";

export const orderLabels = {
  PENDING: "Menunggu konfirmasi", CONFIRMED: "Dikonfirmasi", PROCESSING: "Diproses",
  READY_FOR_PICKUP: "Siap diambil", WAITING_FOR_BATCH: "Menunggu batch",
  BATCH_ASSIGNED: "Dalam Pengiriman Gabungan (belum berangkat)", OUT_FOR_DELIVERY: "Sedang dikirim", COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan", REJECTED: "Ditolak",
};
export const paymentLabels = {
  NONE: "Belum memilih", PENDING_PAYMENT: "Belum bayar", AWAITING_VERIFICATION: "Menunggu verifikasi",
  PAID: "Terverifikasi", REJECTED: "Ditolak",
};
export const methodLabels = { BANK_TRANSFER: "Transfer bank", COD: "Bayar di tempat", PAY_AT_STORE: "Bayar di toko" };
export const fulfillmentLabels = {
  SELF_PICKUP: "Ambil di toko", DIRECT_DELIVERY: "Pengiriman langsung", BATCH_DELIVERY: "Pengiriman batch",
};

export const orderTones = {
  PENDING: "pending", WAITING_FOR_BATCH: "pending", PENDING_PAYMENT: "pending", AWAITING_VERIFICATION: "pending",
  CONFIRMED: "active", PROCESSING: "active", READY_FOR_PICKUP: "active", BATCH_ASSIGNED: "active",
  OUT_FOR_DELIVERY: "active", PAID: "success", COMPLETED: "success", CANCELLED: "danger", REJECTED: "danger",
};

export function compactBranch(branch) {
  return branchLabel(branch).replace(/^Metro Frozen Food\s+[-–—]\s+(?=\S)/i, "");
}
