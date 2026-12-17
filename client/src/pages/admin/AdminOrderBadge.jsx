import { orderLabels, orderTones, paymentLabels } from "./admin-order-labels";

const tableLabels = {
  WAITING_FOR_BATCH: "Menunggu penugasan batch",
  BATCH_ASSIGNED: "Batch belum berangkat",
};

export default function AdminOrderBadge({ status, payment = false, compact = false }) {
  const labels = payment ? paymentLabels : orderLabels;
  const label = labels[status ?? "NONE"] ?? "Tidak tersedia";
  const shortLabel = compact && !payment ? tableLabels[status] : undefined;
  return <span className="admin-order-badge" data-tone={orderTones[status] ?? "neutral"}
    title={shortLabel ? label : undefined}>
    {shortLabel ? <><span aria-hidden="true">{shortLabel}</span>
      <span className="admin-order-sr-only">{status === "WAITING_FOR_BATCH" ? shortLabel : label}</span></> : label}
  </span>;
}
