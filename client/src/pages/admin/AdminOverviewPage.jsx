import Loading from "../../components/Loading";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import Icon from "../../components/Icon";
import { useAuth } from "../../context/useAuth";
import { getAdminOverview } from "../../services/admin.service";
import { formatRupiah } from "../../utils/currency";
import { batchWindow, orderDate } from "../../utils/order-display";
import { compactBranch, fulfillmentLabels, methodLabels, orderLabels, orderTones, paymentLabels } from "./admin-order-labels";
import {
  AdminButton, AdminEmptyState, AdminPageHeader, AdminPanel, AdminPanelHeader, AdminSkeleton,
} from "./AdminUi";
import "./AdminOrders.css";
import "./AdminOverview.css";

const count = new Intl.NumberFormat("id-ID");
const day = new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeZone: "Asia/Jakarta" });
const clock = new Intl.DateTimeFormat("id-ID", { timeStyle: "short", timeZone: "Asia/Jakarta" });
const batchStatuses = {
  CREATED: "Terjadwal", PROCESSING: "Diproses", OUT_FOR_DELIVERY: "Sedang dikirim",
  COMPLETED: "Selesai", CANCELLED: "Dibatalkan",
};
const shortStatuses = { WAITING_FOR_BATCH: "Menunggu batch", BATCH_ASSIGNED: "Batch terjadwal" };

function Metrics({ metrics, loading }) {
  const cards = [
    ["Pesanan Hari Ini", "document", metrics?.ordersToday, "total", "pesanan · semua status"],
    ["Pembayaran Terverifikasi Hari Ini", "card", metrics?.verifiedPaymentsToday, "verified", "Diverifikasi hari ini (WIB)"],
    ["Menunggu Konfirmasi", "clock", metrics?.pendingOrders, "pending", "pesanan · semua tanggal"],
    ["Siap Digabung", "box", metrics?.batchReady?.count, "batch", "pesanan dengan pasangan"],
  ];
  return <section className="admin-orders-metrics" aria-label="Ringkasan operasional" aria-busy={loading}>
    {cards.map(([label, icon, value, key, scope]) => {
      const display = value == null ? "—" : key === "verified" ? formatRupiah(value) : count.format(value);
      return <AdminPanel key={key} className="admin-order-metric" data-metric={key}
        data-attention={key === "pending" && value > 0 ? true : undefined}>
        <span className="admin-order-metric-icon" aria-hidden="true"><Icon name={icon} size={22} /></span>
        <div className="admin-order-metric-value">
          <span>{label}</span>
          {loading ? <AdminSkeleton rows={1} label={"Memuat " + label} /> : <>
            <strong data-long={display.length > 12 ? true : undefined}>{display}</strong>
            <small>{value == null ? "Belum tersedia" : scope}</small>
          </>}
        </div>
      </AdminPanel>;
    })}
  </section>;
}

function Tasks({ metrics, loading }) {
  const pending = metrics?.pendingBreakdown;
  const transfers = pending?.awaitingVerification;
  const ready = metrics?.batchReady?.count;
  const info = [
    pending?.withoutPayment != null && count.format(pending.withoutPayment) + " belum memilih cara bayar",
    pending?.cashSubmitted != null && count.format(pending.cashSubmitted) + " memilih tunai",
  ].filter(Boolean);
  return <AdminPanel className="overview-tasks">
    <AdminPanelHeader title="Yang Perlu Dilakukan" />
    {loading ? <AdminSkeleton label="Memuat tugas" rows={2} /> : <>
      <div className="overview-task-list">
        {transfers > 0 && <div>
          <strong>{count.format(transfers)} transfer menunggu verifikasi</strong>
          <Link className="admin-button admin-button--order-primary"
            to="/admin/orders?status=PENDING&paymentStatus=AWAITING_VERIFICATION">Periksa <Icon name="arrow" size={16} /></Link>
        </div>}
        {ready > 0 && <div>
          <strong>{count.format(ready)} pesanan siap digabung</strong>
          <Link className="admin-button admin-button--order-outline" to="/admin/batches">Jadwalkan <Icon name="arrow" size={16} /></Link>
        </div>}
      </div>
      {transfers === 0 && ready === 0 && <p>Belum ada transfer atau pengiriman gabungan yang perlu ditangani.</p>}
      {(transfers == null || ready == null) && <p>{!metrics ? "Daftar tugas belum tersedia."
        : ready == null ? "Jumlah pesanan yang siap digabung belum tersedia." : "Jumlah transfer belum tersedia."}</p>}
      {info.length > 0 && <p>Pesanan yang menunggu konfirmasi · {info.join(" · ")}</p>}
    </>}
  </AdminPanel>;
}

function RecentOrders({ orders, loading }) {
  return <AdminPanel className="overview-recent">
    <AdminPanelHeader title="Pesanan Terbaru"
      action={<Link className="admin-text-link" to="/admin/orders">Lihat Semua <Icon name="arrow" size={16} /></Link>} />
    {loading ? <AdminSkeleton rows={5} label="Memuat pesanan" /> : !orders?.length ?
      <AdminEmptyState title={orders ? "Belum ada pesanan" : "Pesanan belum tersedia"}
        message={orders ? "Pesanan baru akan muncul di sini." : "Coba muat ulang."} icon="document" /> :
      <ul>{orders.map(order => {
        const code = order.orderCode;
        const payment = order.payment;
        return <li key={order.id}>
          <Link className="overview-order" to={"/admin/orders/" + order.id}>
            <span>
              <strong>{order.customerName}</strong>
              <span className="overview-code" title={code}>
                <span aria-hidden="true">{code.length > 15 ? code.slice(0, 6) + "…" + code.slice(-6) : code}</span>
                <span className="admin-order-sr-only">Lihat pesanan {code}</span>
              </span>
              <time dateTime={order.createdAt}>{orderDate.format(new Date(order.createdAt))} WIB</time>
            </span>
            <span>
              <strong>{compactBranch(order.branch)}</strong>
              <small>{fulfillmentLabels[order.fulfillmentMethod]}</small>
              <small>{payment ? [methodLabels[payment.method], paymentLabels[payment.status]].filter(Boolean).join(" · ")
                : "Belum memilih cara bayar"}</small>
            </span>
            <span>
              <strong>{formatRupiah(order.totalAmount)}</strong>
              <span className="admin-order-badge" data-tone={orderTones[order.status]}>
                {shortStatuses[order.status] ?? orderLabels[order.status] ?? "Status belum tersedia"}
              </span>
            </span>
            <Icon name="arrow" size={16} />
          </Link>
        </li>;
      })}</ul>}
  </AdminPanel>;
}

function DailyBatch({ summary, loading }) {
  const available = summary?.available && Array.isArray(summary.batches);
  return <AdminPanel className="overview-deliveries">
    <AdminPanelHeader title="Batch Hari Ini"
      action={<Link className="admin-text-link" to="/admin/batches">Kelola Batch <Icon name="arrow" size={16} /></Link>} />
    {loading ? <AdminSkeleton label="Memuat jadwal batch" /> : !available || !summary.batches.length ?
      <AdminEmptyState icon="truck" title={available ? "Belum ada pengiriman gabungan hari ini" : "Jadwal belum tersedia"}
        message={available ? "Jadwal akan muncul setelah batch dibuat." : "Coba muat ulang."} /> :
      <ul>{summary.batches.map(batch => <li key={batch.id}>
        <strong>{batch.zoneCode} · {count.format(batch.orderCount)} pesanan</strong>
        <span>{batchWindow(batch)}</span>
        <small>{compactBranch(batch.branch)} · {batch.batchCode}</small>
        <span className="admin-order-badge" data-tone={orderTones[batch.status] ?? "active"}>
          {batchStatuses[batch.status] ?? "Status belum tersedia"}
        </span>
      </li>)}</ul>}
    {summary?.hasMore && <small>Menampilkan 10 jadwal pertama hari ini.</small>}
  </AdminPanel>;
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
  const initialLoading = loading && !data;
  const unauthorized = error?.status === 401 || error?.status === 403;
  function refresh() {
    setState((previous) => ({ ...previous, loading: true, error: null }));
    setRequestVersion((version) => version + 1);
  }

  return (
    <main className="admin-page admin-order-workspace admin-overview-page">
      <AdminPageHeader title="Overview" description={data ? <>
        <time dateTime={data.businessDate}>{day.format(new Date(data.businessDate + "T12:00:00+07:00"))}</time>
        {data.branchSummary?.active != null && <> · {count.format(data.branchSummary.active)} cabang aktif</>}
        {" · "}Diperbarui <time dateTime={data.generatedAt}>{clock.format(new Date(data.generatedAt))} WIB</time>
      </> : null}
        action={<AdminButton variant="order-outline" disabled={loading} onClick={refresh}>
          {loading ? <Loading variant="inline" message="Memuat…" /> : <><Icon name="refresh" size={17} /> Muat ulang</>}
        </AdminButton>} />
      {error && (
        <section className="admin-feedback" role="alert">
          <Icon name="warning" size={20} />
          <p>{unauthorized ? "Akses ditolak atau sesi berakhir. Periksa sesi akun admin Anda." :
            data ? "Pembaruan gagal. Data terakhir masih ditampilkan." : "Ringkasan gagal dimuat. Coba lagi."}</p>
          <AdminButton onClick={refresh}>Coba lagi</AdminButton>
        </section>
      )}
      <Metrics metrics={metrics} loading={initialLoading} />
      <Tasks metrics={metrics} loading={initialLoading} />
      <div className="overview-activity">
        <RecentOrders orders={data?.recentOrders} loading={initialLoading} />
        <DailyBatch summary={data?.dailyBatchSummary} loading={initialLoading} />
      </div>
      <p className="overview-disclosure">Ringkasan dapat mencakup transaksi demo. Stok semua cabang menggunakan data simulasi.</p>
    </main>
  );
}

export default function AdminOverviewPage() {
  const { user, sessionKey, isCurrentSession, verifySession } = useAuth();
  if (user?.role !== "ADMIN" || !isCurrentSession(sessionKey)) return null;
  return <Overview key={sessionKey} accountId={user.id} sessionKey={sessionKey}
    isCurrentSession={isCurrentSession} verifySession={verifySession} />;
}
