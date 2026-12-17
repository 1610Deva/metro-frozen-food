import Icon from "../../components/Icon";
import { AdminPanel } from "./AdminUi";
import "./AdminOrders.css";

const number = new Intl.NumberFormat("id-ID");

export default function AdminMetricCard({ label, value, icon, unit, tone = "neutral" }) {
  return <AdminPanel className="admin-order-metric admin-stock-catalog-kpi" data-tone={tone}>
    <span className="admin-order-metric-icon"><Icon name={icon} size={22} /></span>
    <div className="admin-order-metric-value">
      <span>{label}</span>
      <strong>{value == null ? "—" : number.format(value)}</strong>
      {unit && <small>{unit}</small>}
    </div>
  </AdminPanel>;
}
