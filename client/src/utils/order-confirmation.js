const STATUS_LABELS = {
  PENDING: "Menunggu Verifikasi",
  CONFIRMED: "Dikonfirmasi",
  PROCESSING: "Sedang Diproses",
  READY_FOR_PICKUP: "Siap Diambil",
  WAITING_FOR_BATCH: "Menunggu Pengiriman Gabungan",
  BATCH_ASSIGNED: "Dalam Pengiriman Gabungan (belum berangkat)",
  OUT_FOR_DELIVERY: "Sedang Dikirim",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
  REJECTED: "Ditolak",
};

function nextSteps({ status, fulfillmentMethod }) {
  if (["COMPLETED", "CANCELLED", "REJECTED"].includes(status)) return null;
  if (fulfillmentMethod === "SELF_PICKUP") {
    if (status === "READY_FOR_PICKUP") return "Ambil pesanan di cabang yang tertera.";
    if (status === "PENDING") return "Tunggu konfirmasi sebelum mengambil pesanan di cabang.";
    return "Ambil pesanan di cabang setelah statusnya menunjukkan siap diambil.";
  }
  if (fulfillmentMethod === "DIRECT_DELIVERY") {
    if (status === "PENDING") return "Tunggu konfirmasi pesanan dan proses pengiriman ke alamat tujuan.";
    if (status === "OUT_FOR_DELIVERY") return "Siapkan penerima di alamat tujuan saat pesanan tiba.";
    return "Tunggu kabar tentang proses pengiriman ke alamat tujuan.";
  }
  if (fulfillmentMethod === "BATCH_DELIVERY") {
    if (status === "WAITING_FOR_BATCH") return "Pesanan menunggu pesanan lain yang searah dan konfirmasi admin.";
    if (status === "BATCH_ASSIGNED") return "Pesanan sudah masuk grup dan menunggu keberangkatan.";
    if (status === "OUT_FOR_DELIVERY") return "Pesanan sudah berangkat menuju alamat tujuan.";
    return "Tunggu informasi dari pengelola mengenai pengiriman gabungan.";
  }
  return null;
}

const terminalHeadings = {
  CANCELLED: "Pesanan Dibatalkan",
  REJECTED: "Pesanan Ditolak",
};

export function orderConfirmationPresentation(order) {
  const { status } = order;
  const terminalHeading = terminalHeadings[status];
  return {
    heading: terminalHeading ?? (status === "PENDING" ? "Pesanan Berhasil Dibuat!" : "Konfirmasi Pesanan"),
    statusLabel: STATUS_LABELS[status] ?? "Status belum tersedia",
    attention: Boolean(terminalHeading),
    guidance: nextSteps(order),
  };
}
