import { Link } from "react-router";
import Icon from "../../components/Icon";
import {
  AdminDataTable,
  AdminEmptyState,
  AdminPageHeader,
  AdminPanel,
  AdminPanelHeader,
} from "./AdminUi";

function MissingData({ children = "Data belum tersedia." }) {
  return <AdminEmptyState title="Belum terhubung" message={children} />;
}

function AnalyticsMetric({ label, icon }) {
  return (
    <article className="admin-analytics-metric">
      <span className="admin-analytics-metric__mark" aria-hidden="true">
        <Icon name={icon} size={16} />
      </span>
      <span className="admin-analytics-metric__label">{label}</span>
      <strong>—</strong>
      <span>Data analitik belum tersedia</span>
    </article>
  );
}

export function AdminAnalyticsPage() {
  return (
    <main className="admin-page admin-analytics-page">
      <AdminPageHeader
        eyebrow="04 / DASHBOARD ADMIN"
        title="Analytics"
        description="Pratinjau laporan penjualan dan kebutuhan stok. Sumber data analitik belum terhubung."
        action={(
          <label className="admin-period-filter">
            <span><Icon name="calendar" size={14} /> Periode</span>
            <select disabled aria-label="Periode analytics">
              <option>Periode belum tersedia</option>
            </select>
          </label>
        )}
      />

      {/* BACKEND DATA — total penjualan, produk terlaris, dan penjualan bulan terakhir. */}
      <section className="admin-analytics-metrics" aria-label="Ringkasan analytics">
        <AnalyticsMetric label="Total Penjualan" icon="card" />
        <AnalyticsMetric label="Produk Terlaris" icon="box" />
        <AnalyticsMetric label="Penjualan Bulan Terakhir" icon="analytics" />
      </section>

      <div className="admin-analytics-charts">
        <AdminPanel>
          <AdminPanelHeader
            title="Tren Penjualan Bulanan"
            description="Nilai penjualan dalam juta rupiah."
          />
          <div className="admin-chart-empty">
            <MissingData>Data penjualan bulanan belum tersedia.</MissingData>
          </div>
        </AdminPanel>
        <AdminPanel>
          <AdminPanelHeader
            title="Kategori Paling Banyak Dibeli"
            description="Unit terjual per kategori · seluruh cabang."
          />
          <div className="admin-chart-empty">
            <MissingData>Data penjualan per kategori belum tersedia.</MissingData>
          </div>
        </AdminPanel>
      </div>

      <AdminPanel className="admin-table-panel admin-recommendations">
        <AdminPanelHeader
          title="Rekomendasi Stok"
          description="Tinjau rekomendasi sebelum melakukan restok."
          action={(
            <Link className="admin-text-link" to="/admin/inventory">
              Kelola stok <Icon name="arrow" size={14} />
            </Link>
          )}
        />
        {/* BACKEND DATA — rekomendasi restok */}
        <AdminDataTable columns={["PRODUK", "CABANG", "STOK SAAT INI", "SARAN RESTOK", "ALASAN", "PRIORITAS"]}>
          <tr>
            <td className="admin-table__empty" colSpan={6}>
              <MissingData>Rekomendasi stok belum tersedia.</MissingData>
            </td>
          </tr>
        </AdminDataTable>
      </AdminPanel>
    </main>
  );
}
