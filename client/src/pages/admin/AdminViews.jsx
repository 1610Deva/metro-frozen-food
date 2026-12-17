import Loading from "../../components/Loading";
import { useState } from "react";
import { Link } from "react-router";
import Icon from "../../components/Icon";
import { formatRupiah } from "../../utils/currency";
import { orderDate } from "../../utils/order-display";
import { AdminButton, AdminEmptyState, AdminPageHeader, AdminPanel, AdminPanelHeader, AdminSkeleton } from "./AdminUi";
import { BranchFilter } from "./AdminInventoryUi";
import { compactBranch } from "./admin-order-labels";
import { useCatalogRead } from "./useAdminCatalog";
import AnalyticsCharts from "./AnalyticsCharts";
import "./AdminAnalytics.css";

const count = value => value.toLocaleString("id-ID");
const dateLabel = date => new Date(date).toLocaleDateString("id-ID", { dateStyle: "medium", timeZone: "UTC" });
const batchLabels = {
  CREATED: "Dibuat", PROCESSING: "Diproses", OUT_FOR_DELIVERY: "Sedang dikirim",
  COMPLETED: "Selesai", CANCELLED: "Dibatalkan",
};

function Filters({ current, apply }) {
  const [from, setFrom] = useState(current.from);
  const [to, setTo] = useState(current.to);
  const [branch, setBranch] = useState(current.branch);
  const invalid = from && to && (from > to || Date.parse(to) - Date.parse(from) >= 90 * 86400000);
  const changed = from !== current.from || to !== current.to || branch?.id !== current.branch?.id;
  return <form className="report-filters" onSubmit={event => {
    event.preventDefault();
    if (!invalid) apply({ from, to, branch });
  }}>
    <label>Dari tanggal<input type="date" required value={from} onChange={event => setFrom(event.target.value)} /></label>
    <label>Sampai tanggal<input type="date" required value={to} onChange={event => setTo(event.target.value)} /></label>
    <div><span>Cabang</span>
      <BranchFilter value={branch?.id ?? ""} selected={branch} onChange={setBranch} />
    </div>
    <AdminButton type="submit" variant="primary" disabled={!changed || Boolean(invalid)}>Terapkan</AdminButton>
    {invalid ? <p role="alert">Pilih rentang berurutan hingga 90 hari.</p>
      : changed && <small role="status">Terapkan filter untuk memperbarui laporan.</small>}
  </form>;
}

function Metrics({ orders, payments }) {
  const cards = [
    ["document", "Pesanan dibuat", count(orders.total), "Termasuk yang ditolak atau dibatalkan"],
    ["card", "Pembayaran terverifikasi", formatRupiah(payments.verified), "Menurut tanggal verifikasi, termasuk ongkir"],
    ["analytics", "Rata-rata per pesanan", payments.average === null ? "—" : formatRupiah(payments.average),
      payments.paidOrders ? "Dari " + count(payments.paidOrders) + " pesanan terbayar" : "Belum ada pembayaran"],
    ["check", "Pesanan selesai", count(orders.completed), "Dari pesanan yang dibuat dalam periode ini"],
  ];
  return <section className="report-metrics" aria-label="Ringkasan periode">
    {cards.map(([icon, title, value, note]) => <article key={title}>
      <h2><Icon name={icon} size={17} />{title}</h2>
      <strong>{value}</strong><small>{note}</small>
    </article>)}
  </section>;
}

function Rankings({ products, branches }) {
  return <div className="report-pair">
    <AdminPanel>
      <AdminPanelHeader title="Produk terlaris" description="Lima produk teratas dari pembayaran terverifikasi. Nilai produk tanpa ongkir." />
      {products.length ? <ol className="report-ranking">{products.map((item, index) =>
        <li key={index}><span>{index + 1}</span><div><strong>{item.name}</strong>
          <small>{formatRupiah(item.amount)}</small></div><b>{count(item.units)} unit</b></li>)}</ol>
        : <AdminEmptyState title="Belum ada produk terjual" message="Produk muncul setelah pembayaran terverifikasi." />}
    </AdminPanel>
    <AdminPanel>
      <AdminPanelHeader title="Kinerja cabang" description="Hingga 10 cabang dengan aktivitas, diurutkan menurut nilai pembayaran terverifikasi." />
      {branches.length ? <ul className="report-ranking">{branches.map(row =>
        <li key={row.code}><div><Link className="admin-text-link" to={"/admin/orders?branchId=" + row.id}
          aria-label={"Semua pesanan " + compactBranch(row)}>{compactBranch(row)} <Icon name="arrow" size={14} /></Link>
          <small>{count(row.orders)} dibuat · {count(row.completed)} selesai</small></div>
          <b>{formatRupiah(row.verified)}</b></li>)}</ul>
        : <AdminEmptyState title="Belum ada aktivitas" message="Tidak ada pesanan baru atau pembayaran terverifikasi." />}
    </AdminPanel>
  </div>;
}

function BatchEfficiency({ batches }) {
  const { estimates, statuses, total, eligible, groupedOrders } = batches;
  return <section className="report-batch" aria-label="Efisiensi Batch Delivery">
    <div className="report-batch-heading">
      <div><h2>Efisiensi Batch Delivery</h2>
        <p>{count(total)} batch dibuat · {count(eligible)} tidak dibatalkan · {count(groupedOrders)} pesanan tergabung</p>
      </div>
      <Link to="/admin/batches">Lihat pengiriman <Icon name="arrow" size={16} /></Link>
    </div>
    {estimates ? <dl>
      <div><dt>Estimasi biaya terpisah</dt><dd>{formatRupiah(estimates.separate)}</dd></div>
      <div><dt>Estimasi biaya gabungan</dt><dd>{formatRupiah(estimates.combined)}</dd></div>
      <div><dt>Estimasi penghematan</dt><dd>{formatRupiah(estimates.savings)}</dd>
        <small>{estimates.percent === null ? "Persentase tidak tersedia karena biaya terpisah nol"
          : count(Number(estimates.percent)) + "% dari biaya terpisah"}</small></div>
    </dl> : <p className="report-batch-note">{batches.unavailable === "INCOMPLETE_COSTS"
      ? "Estimasi tidak tersedia karena sebagian biaya batch belum tercatat."
      : total ? "Semua batch dalam periode ini dibatalkan." : "Belum ada batch yang dibuat dalam periode ini."}</p>}
    {total > 0 && <ul>{Object.entries(batchLabels).map(([key, label]) =>
      <li key={key}>{label} <b>{count(statuses[key] ?? 0)}</b></li>)}</ul>}
    <p>Simulasi biaya operasional saat batch dibuat. Estimasi dan jumlah pesanan mengecualikan batch yang dibatalkan. Ongkir pelanggan dihitung terpisah.</p>
  </section>;
}

function Inventory({ inventory, generatedAt }) {
  return <AdminPanel>
    <AdminPanelHeader title="Stok saat ini" description={"Produk dan cabang aktif · " + orderDate.format(new Date(generatedAt)) + " WIB"}
      action={<Link className="admin-text-link" to="/admin/inventory">Kelola stok <Icon name="arrow" size={14} /></Link>} />
    {inventory ? <>
      <p className="report-note">Stok simulasi per produk dan cabang. Filter tanggal tidak berlaku.</p>
      <dl className="report-stock">
        <div><dt>Menipis</dt><dd>{count(inventory.lowStock)}</dd></div>
        <div><dt>Habis</dt><dd>{count(inventory.outOfStock)}</dd></div>
        <div><dt>Belum diatur</dt><dd>{count(inventory.unconfigured)}</dd></div>
      </dl>
      {inventory.items.length ? <>
        <h3>Stok menipis · hingga 5 terendah</h3>
        <ul className="report-ranking">{inventory.items.map((item, i) =>
          <li key={i}><div><strong>{item.name}</strong>
            <small><Link className="admin-text-link" to={"/admin/inventory/" + item.branchId}>
              {item.branch} <Icon name="arrow" size={14} /></Link></small></div>
            <div><b>{item.quantity} unit</b><small>Ambang {item.threshold}</small></div></li>)}</ul>
      </> : <p className="report-note">Tidak ada produk berstatus stok menipis.</p>}
    </> : <p className="report-note">Stok terkini tidak ditampilkan untuk cabang nonaktif.</p>}
  </AdminPanel>;
}

function Insights({ data }) {
  const { inventory, products, branches } = data;
  const stockPath = data.branch?.isActive ? "/admin/inventory/" + data.branch.id : "/admin/inventory";
  const items = [];
  if (inventory?.unconfigured) items.push([count(inventory.unconfigured) + " pasangan produk dan cabang belum memiliki data stok.",
    "Tinjau pengaturan stok.", stockPath]);
  if (inventory?.outOfStock) items.push(["Stok habis pada " + count(inventory.outOfStock) + " pasangan produk dan cabang.",
    "Periksa ketersediaan sebelum menerima pesanan baru.", stockPath]);
  if (inventory?.lowStock) items.push([inventory.items[0].name + " tersisa " + inventory.items[0].quantity +
    " unit di " + inventory.items[0].branch + ".", "Tinjau kebutuhan restok bersama cabang.", "/admin/inventory/" + inventory.items[0].branchId]);
  if (products.length) items.push([products[0].name + " berada di peringkat pertama dengan " + count(products[0].units) +
    " unit terjual.", "Periksa ketersediaan produk di cabang.", stockPath]);
  if (branches.length > 1 && branches[0].verified !== branches[1].verified) {
    items.push([compactBranch(branches[0]) + " mencatat pembayaran terverifikasi tertinggi, " +
      formatRupiah(branches[0].verified) + ".", "Lihat semua pesanan cabang.", "/admin/orders?branchId=" + branches[0].id]);
  }
  if (!items.length) return null;
  return <AdminPanel>
    <AdminPanelHeader title="Hal yang perlu ditinjau" description="Berdasarkan transaksi periode ini dan stok terkini." />
    <ul className="report-insights">{items.map(([fact, action, path]) =>
      <li key={fact}><p>{fact}</p>
        <Link className="admin-text-link" to={path}>{action} <Icon name="arrow" size={14} /></Link></li>)}</ul>
  </AdminPanel>;
}

export function AdminAnalyticsPage() {
  const [filters, setFilters] = useState(null);
  const request = useCatalogRead("analytics", filters ? {
    from: filters.from, to: filters.to, branchId: filters.branch?.id,
  } : {});
  const { data, error, loading, reload } = request;
  const scope = filters ?? data;
  const empty = data && !data.orders.total && !data.payments.paidOrders && !data.batches.total;
  return <main className="admin-page admin-report">
    <AdminPageHeader eyebrow="04 / DASHBOARD ADMIN" title="Analytics"
      description="Pantau pesanan, pembayaran, dan efisiensi pengiriman. Periode awal 30 hari, maksimal 90 hari WIB."
      action={<AdminButton onClick={reload} disabled={loading}>
        {loading ? <Loading variant="inline" message="Memuat…" /> : <><Icon name="refresh" size={16} /> Muat ulang</>}
      </AdminButton>} />
    {scope && <Filters key={[scope.from, scope.to, scope.branch?.id].join("/")} current={scope} apply={setFilters} />}
    {loading && <AdminPanel><AdminSkeleton rows={6} label="Memuat laporan" /></AdminPanel>}
    {error && <AdminPanel>
      <AdminEmptyState title="Laporan gagal dimuat" message={error.message}
        action={<AdminButton onClick={reload}>Coba lagi</AdminButton>} />
    </AdminPanel>}
    {data && <>
      <p className="report-scope" role="status">
        <span><b>{data.branch ? compactBranch(data.branch) : "Semua cabang"}</b> · {dateLabel(data.from)} – {dateLabel(data.to)} WIB</span>
        {empty && <strong>Tidak ada aktivitas transaksi pada periode ini.</strong>}
      </p>
      <Metrics {...data} />
      <AnalyticsCharts {...data} />
      <Rankings {...data} />
      <BatchEfficiency batches={data.batches} />
      <div className="report-pair report-actions">
        <Inventory inventory={data.inventory} generatedAt={data.generatedAt} />
        <Insights data={data} />
      </div>
    </>}
  </main>;
}
