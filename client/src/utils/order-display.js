export const orderDate = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta",
});

export function batchWindow({ slotStart, slotEnd }) {
  return orderDate.formatRange(new Date(slotStart), new Date(slotEnd)) + " WIB";
}

const paymentStatuses = {
  PENDING_PAYMENT: "Menunggu pembayaran",
  AWAITING_VERIFICATION: "Menunggu verifikasi",
  PAID: "Pembayaran terverifikasi",
  REJECTED: "Pembayaran ditolak",
};
export const paymentMethods = { BANK_TRANSFER: "Transfer Bank", COD: "Bayar di Tempat", PAY_AT_STORE: "Bayar di Toko" };

export function paymentLabel(payment) {
  if (!payment) return "Metode pembayaran belum tersimpan";
  return [paymentMethods[payment.method], paymentStatuses[payment.status]].filter(Boolean).join(" · ");
}

export function receiptPaymentNotice(payment) {
  return payment?.status === "PAID" ? "Pembayaran terverifikasi." : "Dokumen ini bukan bukti pelunasan.";
}
