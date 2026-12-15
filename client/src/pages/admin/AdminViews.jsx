import { useState } from "react";
import { Link } from "react-router";
import Icon from "../../components/Icon";
import {
  AdminButton,
  AdminDataTable,
  AdminEmptyState,
  AdminModal,
  AdminPageHeader,
  AdminPanel,
  AdminPanelHeader,
  AdminStatus,
} from "./AdminUi";

function MissingData({ children = "Data belum tersedia." }) {
  return <AdminEmptyState title="Belum terhubung" message={children} />;
}

function DisabledFilter({ label, value }) {
  return (
    <label className="admin-filter">
      <span className="admin-filter__label">{label}</span>
      <select disabled aria-label={label}>
        <option>{value}</option>
      </select>
    </label>
  );
}

export function AdminOrdersPage() {
  return (
    <main className="admin-page admin-orders-page">
      <AdminPageHeader
        eyebrow="02 / DASHBOARD ADMIN"
        title="Manajemen Pesanan"
        description="Pantau pengiriman, pembayaran, dan status setiap pesanan."
      />

      <AdminPanel className="admin-table-panel">
        <AdminPanelHeader
          title="Daftar Pesanan"
          description="Daftar lengkap, pencarian, dan filter menunggu integrasi pengelolaan pesanan."
          action={<AdminStatus>Pratinjau</AdminStatus>}
        />
        <div className="admin-table-toolbar">
          <label className="admin-search admin-search--disabled">
            <span className="admin-search__icon" aria-hidden="true" />
            <input disabled aria-label="Cari pesanan" placeholder="Cari ID atau nama pelanggan..." />
          </label>
          <DisabledFilter label="Cabang" value="Semua cabang" />
          <DisabledFilter label="Metode" value="Semua metode" />
          <DisabledFilter label="Status" value="Semua status" />
        </div>

        {/* BACKEND DATA — daftar, filter, status pembayaran pesanan. */}
        <AdminDataTable label="Pratinjau daftar pesanan" columns={[
          "ID PESANAN",
          "PELANGGAN",
          "CABANG",
          "METODE",
          "PEMBAYARAN",
          "STATUS PESANAN",
          { key: "total", content: "TOTAL", className: "admin-number" },
        ]}>
          <tr>
            <td className="admin-table__empty" colSpan={7}>
              <MissingData>Lima pesanan terbaru sudah tersedia di Overview.</MissingData>
            </td>
          </tr>
        </AdminDataTable>

        <div className="admin-pagination" aria-label="Navigasi halaman pesanan">
          <span>Pagination tersedia setelah daftar pesanan terhubung.</span>
          <div>
            <button type="button" disabled aria-label="Halaman sebelumnya">‹</button>
            <button type="button" disabled aria-current="page">—</button>
            <button type="button" disabled aria-label="Halaman berikutnya">›</button>
          </div>
        </div>
      </AdminPanel>
    </main>
  );
}

function BatchPreview({ onClose }) {
  return (
    <AdminModal
      eyebrow="SIMULASI BATCH"
      title="Pratinjau Batch Pengiriman"
      onClose={onClose}
      footer={<AdminButton variant="primary" onClick={onClose}>Kembali ke Daftar</AdminButton>}
    >
      <div className="admin-batch-preview__summary">
        <span className="admin-batch-preview__icon" aria-hidden="true">
          <Icon name="truck" size={20} />
        </span>
        <div>
          <strong>Data pesanan belum tersedia</strong>
          <p>Cabang dan slot pengiriman belum dapat ditentukan.</p>
        </div>
      </div>
      <p className="admin-modal__note">Ini hanya pratinjau. Tidak ada batch yang dibuat.</p>
    </AdminModal>
  );
}

export function AdminBatchPage() {
  const [previewOpen, setPreviewOpen] = useState(false);

  return (
    <main className="admin-page admin-batch-page">
      <AdminPageHeader
        eyebrow="03 / DASHBOARD ADMIN"
        title="Batch Delivery"
        description="Gabungkan pesanan yang searah dalam satu jadwal pengantaran."
      />

      <section className="admin-page-notice">
        <span className="admin-page-notice__mark" aria-hidden="true">
          <Icon name="pin" size={15} />
        </span>
        <div>
          <strong>Pratinjau pengelompokan</strong>
          <p>Penentuan kandidat dan pembuatan batch menunggu aturan zona, slot, dan integrasi Data Science.</p>
        </div>
        <AdminStatus>Slot belum tersedia</AdminStatus>
      </section>

      <div className="admin-batch-grid">
        <AdminPanel className="admin-batch-orders">
          <AdminPanelHeader
            title="Pesanan Bisa Digabung"
            description="Daftar kandidat belum terhubung dengan pemeriksaan kelayakan."
            action={<AdminStatus>— PESANAN</AdminStatus>}
          />
          {/* BACKEND DATA — daftar pesanan eligible/excluded dan slot pengiriman */}
          <AdminDataTable label="Pratinjau kandidat batch" columns={["PESANAN", "PELANGGAN", "CABANG", "ZONA / SLOT", "STATUS"]}>
            <tr>
              <td className="admin-table__empty" colSpan={5}>
                <MissingData>Kandidat akan tampil setelah pemeriksaan kelayakan tersedia.</MissingData>
              </td>
            </tr>
          </AdminDataTable>
          <div className="admin-selection-summary">
            <span>Belum ada pesanan terpilih.</span>
            <AdminButton variant="primary" onClick={() => setPreviewOpen(true)}>
              Pratinjau Batch <Icon name="arrow" size={14} />
            </AdminButton>
          </div>
        </AdminPanel>

        <AdminPanel className="admin-batch-map">
          <AdminPanelHeader
            title="Pratinjau Rute"
            description="Rute belum terhubung."
          />
          <div className="admin-map-placeholder">
            <span className="admin-map-placeholder__pin" aria-hidden="true">
              <Icon name="pin" size={17} />
            </span>
            <p>Pratinjau memerlukan pesanan terpilih dan integrasi penentuan rute.</p>
          </div>
          <div className="admin-map-summary">
            <span>Urutan pemberhentian</span>
            <strong>Belum tersedia</strong>
          </div>
        </AdminPanel>
      </div>

      {previewOpen && <BatchPreview onClose={() => setPreviewOpen(false)} />}
    </main>
  );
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
