import { useEffect, useState } from "react";
import { Link } from "react-router";
import Icon from "../../components/Icon";
import { getBranches } from "../../services/branch.service";
import {
  AdminDataTable,
  AdminEmptyState,
  AdminPanel,
  AdminPanelHeader,
  AdminStatus,
} from "./AdminUi";

const overviewMetrics = [
  { label: "Pesanan hari ini", icon: "document", helper: "Pesanan masuk" },
  { label: "Pendapatan hari ini", icon: "card", helper: "Pembayaran terverifikasi" },
  { label: "Perlu diproses", icon: "clock", helper: "Pesanan menunggu" },
  { label: "Siap digabung", icon: "box", helper: "Pesanan cocok untuk batch" },
];

function MetricCard({ label, icon, helper }) {
  return (
    <article className="admin-metric-card">
      <div className="admin-metric-card__icon" aria-hidden="true">
        <Icon name={icon} size={18} />
      </div>
      <div className="admin-metric-card__content">
        <span className="admin-metric-card__label">{label}</span>
        <strong>—</strong>
        <span className="admin-metric-card__status">{helper} · data belum tersedia</span>
      </div>
    </article>
  );
}

export default function AdminOverviewPage() {
  const [branchCount, setBranchCount] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadBranches() {
      try {
        const branches = await getBranches({ signal: controller.signal });
        if (controller.signal.aborted) return;

        setBranchCount(branches.length);
      } catch {
        if (controller.signal.aborted) return;

        setBranchCount(null);
      }
    }

    // BACKEND DATA — ambil jumlah cabang dari GET /branches.
    loadBranches();

    return () => controller.abort();
  }, []);

  return (
    <main className="admin-overview admin-overview-page">
      <div className="admin-overview__heading">
        <div>
          <span className="admin-overview__eyebrow">01 / DASHBOARD ADMIN</span>
          <h1>Overview</h1>
          <p>Ringkasan operasional lintas cabang, dalam satu tampilan.</p>
        </div>
      </div>

      <section className="admin-overview__notice" aria-label="Pantau operasional Surabaya">
        <div className="admin-overview__notice-copy">
          <span className="admin-overview__notice-eyebrow">PANTAU OPERASIONAL / SURABAYA</span>
          <strong>Hari ini di Metro</strong>
          <p>Lihat pesanan yang perlu ditangani dan batch yang siap disusun.</p>
        </div>
        <span className="admin-overview__notice-tag">
          {branchCount === null ? "Cabang belum tersedia" : `${branchCount} cabang di Surabaya`}
        </span>
      </section>

      {/* BACKEND DATA — metrik penjualan, pesanan, dan batch */}
      <section className="admin-overview__metrics" aria-label="Ringkasan operasional">
        {overviewMetrics.map((metric) => <MetricCard key={metric.label} {...metric} />)}
      </section>

      <div className="admin-overview__panels">
        <AdminPanel className="admin-overview-orders">
          <AdminPanelHeader
            title="Pesanan Terbaru"
            description="Lima pesanan terakhir dari semua cabang."
            action={(
              <Link className="admin-text-link" to="/admin/orders">
                Lihat semua <Icon name="arrow" size={14} />
              </Link>
            )}
          />
          {/* BACKEND DATA — tabel daftar pesanan Admin. */}
          <AdminDataTable columns={["ID PESANAN", "PELANGGAN", "METODE", "TOTAL", "STATUS"]}>
            <tr>
              <td className="admin-table__empty" colSpan={5}>
                <AdminEmptyState
                  title="Pesanan terbaru belum tersedia"
                  message="Data pesanan akan tampil setelah tersedia."
                  icon="document"
                />
              </td>
            </tr>
          </AdminDataTable>
        </AdminPanel>

        <AdminPanel className="admin-overview-panel--batch">
          <AdminPanelHeader
            title="Batch Hari Ini"
            description="Pengiriman gabungan"
          />
          <div className="admin-today-batch">
            <AdminStatus>DATA BELUM TERSEDIA</AdminStatus>
            <strong>Belum ada ringkasan batch</strong>
            <p>Cabang, slot, dan jumlah pesanan akan tampil setelah data tersedia.</p>
          </div>
          <Link className="admin-batch-cta" to="/admin/batches">
            Buka Batch Delivery <Icon name="arrow" size={16} />
          </Link>
          <p className="admin-batch-help">Cek pesanan terpilih dan pratinjau rute sebelum membuat batch.</p>
        </AdminPanel>
      </div>
    </main>
  );
}
