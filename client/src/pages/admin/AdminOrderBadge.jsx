import { orderLabels, orderTones, paymentLabels } from "./admin-order-labels";

export default function AdminOrderBadge({ status, payment = false }) {
  const labels = payment ? paymentLabels : orderLabels;
  return <span className="admin-order-badge" data-tone={orderTones[status] ?? "neutral"}>
    {labels[status ?? "NONE"] ?? "Tidak tersedia"}
  </span>;
}
