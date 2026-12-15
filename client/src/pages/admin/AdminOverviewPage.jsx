import { useEffect, useState } from "react";
import { Link } from "react-router";
import Icon from "../../components/Icon";
import { useAuth } from "../../context/useAuth";
import { getAdminOverview } from "../../services/admin.service";
import { branchLabel } from "../../utils/branch-display";
import { METHODS } from "../../utils/checkout";
import { formatRupiah } from "../../utils/currency";
import { orderConfirmationPresentation } from "../../utils/order-confirmation";
import { orderDate, paymentLabel } from "../../utils/order-display";
import {
  AdminButton, AdminDataTable, AdminEmptyState, AdminPageHeader, AdminPanel,
  AdminPanelHeader, AdminSkeleton, AdminStatus,
} from "./AdminUi";

const count = new Intl.NumberFormat("id-ID");
const day = new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: "Asia/Jakarta" });
const recentColumns = [
  "PESANAN", "PELANGGAN", "PEMENUHAN", "STATUS PESANAN", "PEMBAYARAN",
  { key: "total", content: "TOTAL", className: "admin-number" },
];
const batchStatuses = {
  CREATED: "Dibuat", PROCESSING: "Diproses", OUT_FOR_DELIVERY: "Sedang dikirim",
  COMPLETED: "Selesai", CANCELLED: "Dibatalkan",
};

function MetricCard({ label, icon, helper, value, loading }) {
  return (
    <article className="admin-metric-card">
      <div className="admin-metric-card__icon" aria-hidden="true"><Icon name={icon} size={20} /></div>
      <div className="admin-metric-card__content">
        <h2 className="admin-metric-card__label">{label}</h2>
        {loading ? <AdminSkeleton rows={1} label={`Memuat ${label}`} /> : <strong>{value ?? "—"}</strong>}
        <span className="admin-metric-card__status">{helper}</span>
      </div>
    </article>
  );
}

function RecentOrders({ orders, loading }) {
  return (
    <AdminPanel className="admin-overview-orders">
      <AdminPanelHeader title="Pesanan Terbaru"
        description="Lima pesanan terakhir dari semua cabang. Halaman Manajemen Pesanan masih berupa pratinjau."
        action={<Link className="admin-text-link" to="/admin/orders">Lihat Semua <Icon name="arrow" size={16} /></Link>}
      />
      <AdminDataTable columns={recentColumns} label="Pesanan terbaru" busy={loading}>
        {loading && Array.from({ length: 4 }, (_, index) => (
          <tr key={index} aria-hidden="true">
            {recentColumns.map((column) => <td key={column.key ?? column}><AdminSkeleton rows={1} /></td>)}
          </tr>
        ))}
        {!loading && !orders?.length && (
          <tr><td className="admin-table__empty" colSpan={recentColumns.length}>
            <AdminEmptyState title={orders ? "Belum ada pesanan" : "Pesanan belum dapat ditampilkan"}
              message={orders ? "Pesanan yang masuk akan tampil di sini." : "Muat ulang ringkasan atau periksa akses akun."} icon="document" />
          </td></tr>
        )}
        {orders?.map((order) => (
          <tr key={order.id}>
            <td><strong>{order.orderCode}</strong><time className="admin-cell-detail" dateTime={order.createdAt}>{orderDate.format(new Date(order.createdAt))} WIB</time></td>
            <td>{order.customerName}</td>
            <td><strong>{branchLabel(order.branch)}</strong><span className="admin-cell-detail">{METHODS.find(({ id }) => id === order.fulfillmentMethod)?.label}</span></td>
            <td><AdminStatus variant={order.status === "PENDING" ? "warning" : order.status === "COMPLETED" ? "success" : "neutral"}>
              {orderConfirmationPresentation(order).statusLabel}
            </AdminStatus></td>
            <td>{paymentLabel(order.payment)}</td>
            <td className="admin-number"><strong>{formatRupiah(order.totalAmount)}</strong></td>
          </tr>
        ))}
      </AdminDataTable>
    </AdminPanel>
  );
}

function DailyBatch({ summary, loading }) {
  return (
    <AdminPanel className="admin-overview-panel--batch">
      <AdminPanelHeader title="Batch Hari Ini" description="Slot pengiriman yang bersinggungan dengan hari ini (WIB)." />
      {loading && <AdminSkeleton label="Memuat jadwal batch" />}
      {!loading && (!summary?.available || summary.batches.length === 0) && (
        <AdminEmptyState icon="box"
          title={summary?.available ? "Belum ada batch terjadwal" : "Jadwal batch belum dapat ditampilkan"}
          message={summary?.available ? "Batch yang sudah tercatat untuk hari ini akan muncul di sini." : "Coba muat ulang ringkasan."} />
      )}
      {summary?.available && summary.batches.length > 0 && (
        <ul className="admin-batch-list">
          {summary.batches.map((batch) => (
            <li key={batch.id}>
              <strong>{batch.batchCode}</strong>
              <AdminStatus>{batchStatuses[batch.status]}</AdminStatus>
              <span>{branchLabel(batch.branch)} · {batch.zoneCode} · {count.format(batch.orderCount)} pesanan</span>
              <span>{orderDate.format(new Date(batch.slotStart))} – {orderDate.format(new Date(batch.slotEnd))} WIB</span>
            </li>
          ))}
        </ul>
      )}
      {summary?.hasMore && <p className="admin-batch-help">Menampilkan 10 slot pertama hari ini.</p>}
      <Link className="admin-batch-cta" to="/admin/batches">Buka Pratinjau Batch <Icon name="arrow" size={16} /></Link>
    </AdminPanel>
  );
}

function Overview({ accountId, sessionKey, isCurrentSession, verifySession }) {
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const current = () => !controller.signal.aborted && isCurrentSession(sessionKey);
    getAdminOverview({ accountId, signal: controller.signal }).then((data) => {
      if (current()) setState({ loading: false, data, error: null });
    }).catch((error) => {
      if (!current()) return;
      const denied = error.status === 401 || error.status === 403;
      setState((previous) => ({ loading: false, data: denied ? null : previous.data, error }));
      if (denied) void verifySession(sessionKey).catch(() => {});
    });
    return () => controller.abort();
  }, [accountId, sessionKey, isCurrentSession, verifySession, requestVersion]);

  const { loading, data, error } = state;
  const metrics = data?.metrics;
  const breakdown = metrics?.pendingBreakdown;
  const initialLoading = loading && !data;
  const unauthorized = error?.status === 401 || error?.status === 403;
  function refresh() {
    setState((previous) => ({ ...previous, loading: true, error: null }));
    setRequestVersion((version) => version + 1);
  }

  return (
    <main className="admin-page admin-overview-page">
      <AdminPageHeader title="Overview" description="Ringkasan operasional lintas cabang."
        action={<AdminButton variant="primary" disabled={loading} onClick={refresh}>{loading ? "Memuat…" : "Muat ulang"}</AdminButton>} />
      <section className="admin-overview__notice" aria-label="Pantau operasional Surabaya">
        <div className="admin-overview__notice-copy">
          <strong>Hari Ini di Metro</strong>
          {data && <>
            <p>{day.format(new Date(`${data.businessDate}T12:00:00+07:00`))} · WIB</p>
            <p>Pembaruan terakhir <time dateTime={data.generatedAt}>{orderDate.format(new Date(data.generatedAt))} WIB</time></p>
          </>}
        </div>
        <span className="admin-overview__notice-tag">
          {data ? `${count.format(data.branchSummary.active)} cabang aktif` : loading ? "Memuat cabang…" : "Jumlah cabang belum tersedia"}
        </span>
      </section>
      {error && (
        <section className="admin-feedback" role="alert">
          <Icon name="warning" size={20} />
          <p>{unauthorized ? "Akses ditolak atau sesi berakhir. Periksa sesi akun admin Anda." :
            data ? "Pembaruan gagal. Data terakhir masih ditampilkan." : "Ringkasan gagal dimuat. Coba lagi."}</p>
          <AdminButton onClick={refresh}>Coba lagi</AdminButton>
        </section>
      )}
      <section className="admin-overview__metrics" aria-label="Ringkasan operasional" aria-busy={loading}>
        <MetricCard label="Pesanan Hari Ini" icon="document" helper="Pesanan masuk hari ini, semua status."
          value={metrics && count.format(metrics.ordersToday)} loading={initialLoading} />
        <MetricCard label="Pembayaran Terverifikasi Hari Ini" icon="card" helper="Total pembayaran berstatus PAID yang diverifikasi hari ini."
          value={metrics && formatRupiah(metrics.verifiedPaymentsToday)} loading={initialLoading} />
        <MetricCard label="Perlu Diproses" icon="clock" helper="Menunggu verifikasi pesanan, semua tanggal."
          value={metrics && count.format(metrics.pendingOrders)} loading={initialLoading} />
        <MetricCard label="Siap Digabung" icon="box"
          helper={metrics?.batchReady.reason === "BATCH_ELIGIBILITY_UNAVAILABLE" ? "Aturan zona dan slot batch belum tersedia." : "Kesiapan batch belum tersedia."}
          value={metrics?.batchReady.count} loading={initialLoading} />
      </section>
      {breakdown && (
        <p className="admin-overview-note">
          <strong>Pembayaran pesanan PENDING:</strong> {count.format(breakdown.withoutPayment)} tanpa metode tersimpan ·{" "}
          {count.format(breakdown.awaitingVerification)} menunggu verifikasi pembayaran ·{" "}
          {count.format(breakdown.cashSubmitted)} memilih tunai.
        </p>
      )}
      <p className="admin-overview-note">Ringkasan dapat mencakup transaksi demo. Data stok pada seluruh cabang merupakan simulasi.</p>
      <div className="admin-overview__panels">
        <RecentOrders orders={data?.recentOrders} loading={initialLoading} />
        <DailyBatch summary={data?.dailyBatchSummary} loading={initialLoading} />
      </div>
    </main>
  );
}

export default function AdminOverviewPage() {
  const { user, sessionKey, isCurrentSession, verifySession } = useAuth();
  if (user?.role !== "ADMIN" || !isCurrentSession(sessionKey)) return null;
  return <Overview key={sessionKey} accountId={user.id} sessionKey={sessionKey}
    isCurrentSession={isCurrentSession} verifySession={verifySession} />;
}
