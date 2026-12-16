import {
  Area, AreaChart, CartesianGrid, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { formatRupiah } from "../../utils/currency";
import { fulfillmentLabels, orderLabels } from "./admin-order-labels";
import { AdminEmptyState, AdminPanel, AdminPanelHeader } from "./AdminUi";

const shortDate = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" });
const dayLabel = date => date ? shortDate.format(new Date(date)) : "";
const compact = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });
const colors = { SELF_PICKUP: "#1c385d", DIRECT_DELIVERY: "#f3c523", BATCH_DELIVERY: "#16847f" };

function PaymentChart({ payments }) {
  const points = payments.trend.map(row => ({ ...row, value: Number(row.amount) }));
  return <AdminPanel>
    <AdminPanelHeader title="Pembayaran harian" description="Jumlah pembayaran menurut tanggal verifikasi (WIB)." />
    {payments.paidOrders === 0 ? <AdminEmptyState title="Belum ada pembayaran terverifikasi"
      message="Pembayaran akan muncul pada tanggal verifikasi." icon="card" /> : <>
      <div className="report-plot" aria-label="Grafik pembayaran terverifikasi dalam rupiah">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={points} margin={{ top: 12, right: 16, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="payment-shade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#347bb5" stopOpacity={0.28} />
                <stop offset="100%" stopColor="#347bb5" stopOpacity={0.015} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="#dce5ee" strokeDasharray="4 4" />
            <XAxis dataKey="date" tickFormatter={dayLabel} minTickGap={24} tickMargin={8}
              tickLine={false} axisLine={false} />
            <YAxis width={64} tickFormatter={value => "Rp" + compact.format(value)}
              tickLine={false} axisLine={false} />
            <Tooltip labelFormatter={dayLabel} formatter={value => [formatRupiah(value), "Dibayar"]} />
            <Area dataKey="value" type="linear" stroke="#1c385d" strokeWidth={2.5}
              fill="url(#payment-shade)" dot={points.length <= 7} activeDot={{ fill: "#f3c523", stroke: "#1c385d" }}
              isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <details className="report-detail">
        <summary>Rincian harian</summary>
        <dl tabIndex={0} aria-label="Pembayaran per hari">{points.map(row =>
          <div key={row.date}><dt>{dayLabel(row.date)}</dt><dd>{formatRupiah(row.amount)}</dd></div>)}</dl>
      </details>
    </>}
  </AdminPanel>;
}

function FulfillmentChart({ orders }) {
  const slices = Object.entries(fulfillmentLabels).map(([key, name]) =>
    ({ name, value: orders.fulfillment[key] ?? 0, fill: colors[key] }));
  return <AdminPanel>
    <AdminPanelHeader title="Metode pemenuhan" description="Semua pesanan yang dibuat dalam periode ini." />
    {!orders.total ? <AdminEmptyState title="Belum ada pesanan" message="Pilih periode atau cabang lain." /> : <>
      <div className="report-donut">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={slices} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="95%"
              strokeWidth={2} isAnimationActive={false} />
            <Tooltip formatter={value => value + " pesanan"} />
          </PieChart>
        </ResponsiveContainer>
        <div><strong>{orders.total.toLocaleString("id-ID")}</strong>pesanan</div>
      </div>
      <dl className="report-legend">{slices.map(row => <div key={row.name}>
        <dt><i style={{ backgroundColor: row.fill }} />{row.name}</dt>
        <dd>{row.value.toLocaleString("id-ID")}</dd>
      </div>)}</dl>
      <details className="report-detail">
        <summary>Status pesanan saat ini</summary>
        <dl>{Object.entries(orderLabels).map(([key, label]) =>
          <div key={key}><dt>{label}</dt><dd>{orders.statuses[key] ?? 0}</dd></div>)}</dl>
      </details>
    </>}
  </AdminPanel>;
}

export default function AnalyticsCharts({ orders, payments }) {
  return <div className="report-pair report-charts">
    <PaymentChart payments={payments} />
    <FulfillmentChart orders={orders} />
  </div>;
}
