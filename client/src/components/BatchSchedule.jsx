import { batchWindow } from "../utils/order-display";

const date = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric",
});

export default function BatchSchedule({ order, payment = order.payment, compact = false }) {
  const schedule = order.batchSchedule;
  if (!schedule || ["CANCELLED", "REJECTED"].includes(order.status)) return null;
  const { slotStart, zoneCode, earliestDate, reviewDate, review, waitingDays } = schedule;
  if (compact) return <div className="customer-batch-schedule customer-batch-schedule--compact" data-review={review || undefined}>
    {slotStart && schedule.slotEnd ? <>
      <span>Jadwal pengiriman</span>
      <strong>{batchWindow(schedule)}</strong>
    </> : <>
      {earliestDate && <strong>Paling awal {date.format(new Date(earliestDate))}</strong>}
      <span>Jadwal belum dikonfirmasi</span>
      {review ? <span className="customer-history-review">
        {review === "OVERDUE" ? "Melewati H+3. Perlu tindak lanjut admin." : "Masuk H+3. Perlu ditinjau admin."}
      </span> : reviewDate && <span>Pesanan yang sudah dibayar dan belum tergabung ditinjau mulai {date.format(new Date(reviewDate))} (H+3).</span>}
    </>}
  </div>;
  const status = {
    BATCH_ASSIGNED: "Batch terjadwal",
    OUT_FOR_DELIVERY: "Dalam pengiriman",
    COMPLETED: "Pesanan selesai",
    WAITING_FOR_BATCH: review ? "Memerlukan tindak lanjut admin" : "Menunggu penggabungan pesanan",
  }[order.status] ?? (payment?.status === "AWAITING_VERIFICATION" ? "Menunggu verifikasi pembayaran"
    : payment?.status === "PAID" ? "Menunggu konfirmasi admin" : "Menunggu pembayaran");
  return <div className="customer-batch-schedule" data-review={review || undefined}>
    <strong>{status}{zoneCode && " · " + zoneCode}</strong>
    {slotStart ? <div>{batchWindow(schedule)}</div> : <>
      <div>Paling awal {date.format(new Date(earliestDate))}. Jadwal belum dikonfirmasi.</div>
      {review ? <div>Sudah {waitingDays} hari sejak pemesanan. Pesanan belum tergabung dan perlu ditinjau admin.</div>
        : <div>Jika sudah dibayar dan belum tergabung, evaluasi admin mulai {date.format(new Date(reviewDate))} (H+3).</div>}
    </>}
  </div>;
}
