import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import Icon from "../../components/Icon";
import { AdminButton, AdminDataTable, AdminEmptyState, AdminPageHeader, AdminPanel } from "./AdminUi";
import { CatalogField, CatalogPagination } from "./AdminCatalogUi";
import { BranchFilter } from "./AdminInventoryUi";
import { compactBranch, fulfillmentLabels, methodLabels, orderLabels, paymentLabels } from "./admin-order-labels";
import OrderBadge from "./AdminOrderBadge";
import { useCatalogRead } from "./useAdminCatalog";
import { formatRupiah } from "../../utils/currency";
import { orderDate } from "../../utils/order-display";
import "./AdminOrders.css";

const columns = [
  { key: "order", content: "Pesanan", width: 176 },
  { key: "customer", content: "Pelanggan", width: 210 },
  { key: "branch", content: "Cabang / Pengiriman", width: 150 },
  { key: "total", content: "Total", width: 152, className: "admin-number" },
  { key: "status", content: "Status Pesanan", width: 180 },
  { key: "payment", content: "Pembayaran", width: 180 },
  { key: "action", content: "Aksi", width: 148 },
];
const metrics = [
  ["Total Pesanan", "total", "document"],
  ["Menunggu Konfirmasi", "pending", "clock"],
  ["Transfer untuk Diperiksa", "waitingTransfer", "card"],
  ["Pesanan Selesai", "completed", "check"],
];

function FilterSelect({ name, label, options, value, onChange }) {
  return <CatalogField name={name} label={label}>{(attrs) =>
    <select {...attrs} value={value ?? ""} onChange={(event) => onChange({ [name]: event.target.value })}>
      <option value="">Semua</option>
      {Object.entries(options).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>}
  </CatalogField>;
}

function OrderIdentity({ order }) {
  const code = order.orderCode;
  const [copyState, setCopyState] = useState(null);
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopyState("copied");
    } catch {
      setCopyState("manual");
    }
  }
  return <div className="admin-order-cell">
    <div className="admin-order-code">
      <strong title={code}>{code.length > 15 ? `${code.slice(0, 6)}…${code.slice(-6)}` : code}</strong>
      <AdminButton className="admin-order-copy" aria-label={`Salin kode pesanan ${code}`}
        title={copyState === "copied" ? "Kode disalin" : "Salin kode pesanan"} onClick={copyCode}>
        <Icon name={copyState === "copied" ? "check" : "copy"} size={16} />
      </AdminButton>
    </div>
    <time dateTime={order.createdAt}>{orderDate.format(new Date(order.createdAt))} WIB</time>
    <span role="status" className={copyState === "manual" ? "admin-order-copy-fallback" : "admin-order-sr-only"}>
      {copyState === "copied" ? "Kode pesanan disalin." : copyState === "manual" ? `Salin manual: ${code}` : ""}
    </span>
  </div>;
}

function BranchAndMethod({ order }) {
  return <div className="admin-order-cell"><strong>{compactBranch(order.branch)}</strong>
    <small>{fulfillmentLabels[order.fulfillmentMethod]}</small>
  </div>;
}

function PaymentCell({ payment }) {
  return <div className="admin-order-cell">
    <OrderBadge payment status={payment?.status} />
    {payment && <small>{methodLabels[payment.method]}</small>}
  </div>;
}

function OrderLink({ order, search }) {
  return <Link className="admin-button admin-button--order-primary admin-order-detail-link" to={order.id}
    state={{ ordersSearch: search }} aria-label={"Lihat detail pesanan " + order.orderCode}>Lihat detail <Icon name="arrow" size={15} /></Link>;
}

function OrderResults({ items, search, loading, refreshing }) {
  const scrollHintId = useId();
  return <div className="admin-order-results" aria-busy={loading || refreshing}>
    <p className="admin-order-scroll-hint" id={scrollHintId}>Geser tabel untuk melihat kolom lainnya.</p>
    <AdminDataTable className="admin-order-table" label="Daftar pesanan" columns={columns}
      describedBy={scrollHintId} busy={loading || refreshing}>
      {loading ? [0, 1, 2, 3].map((row) => <tr key={row} aria-hidden="true">
        {columns.map(({ key, className }) => <td key={key} className={className}>
          <span className={`admin-order-placeholder admin-order-placeholder--${key}`} />
          {["order", "branch", "payment"].includes(key) && <span className="admin-order-placeholder admin-order-placeholder--short" />}
        </td>)}
      </tr>) : items.map((order) => <tr key={order.id}>
        <td><OrderIdentity order={order} /></td>
        <td><span className="admin-order-name" title={order.customer.name}>{order.customer.name}</span></td>
        <td><BranchAndMethod order={order} /></td>
        <td className="admin-number"><strong>{formatRupiah(order.totalAmount)}</strong></td>
        <td><OrderBadge status={order.status} /></td>
        <td><PaymentCell payment={order.payment} /></td>
        <td><OrderLink order={order} search={search} /></td>
      </tr>)}
    </AdminDataTable>
    <ul className="admin-order-cards" aria-label="Daftar pesanan">
      {loading ? [0, 1, 2].map((row) => <li key={row} aria-hidden="true">
        <span className="admin-order-placeholder" /><span className="admin-order-placeholder admin-order-placeholder--short" />
        <span className="admin-order-placeholder" />
      </li>) : items.map((order) => <li key={order.id}>
        <header><OrderIdentity order={order} /><strong>{formatRupiah(order.totalAmount)}</strong></header>
        <div className="admin-order-cell"><strong>{order.customer.name}</strong><BranchAndMethod order={order} /></div>
        <div className="admin-order-card-status">
          <div><small>Status pesanan</small><OrderBadge status={order.status} /></div>
          <div><small>Pembayaran</small><PaymentCell payment={order.payment} /></div>
        </div>
        <OrderLink order={order} search={search} />
      </li>)}
    </ul>
  </div>;
}

export default function AdminOrdersPage() {
  const [params, setParams] = useSearchParams();
  const [draft, setDraft] = useState(null);
  const [branch, setBranch] = useState(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const searchRef = useRef(null);
  const advancedId = useId();
  const query = Object.fromEntries(params);
  const search = query.search ?? "";
  const searchInput = draft?.source === search ? draft.value : search;
  const badDates = Boolean(query.from && query.to && query.from > query.to);
  const advancedCount = [query.fulfillmentMethod, query.from || query.to].filter(Boolean).length;
  const filtered = Boolean(search || query.status || query.paymentStatus || query.branchId || advancedCount);
  const request = useCatalogRead("orders", query, { enabled: !badDates, keepDataOnReload: true });
  const summary = request.data?.summary;
  const set = useCallback((values, replace = false) => {
    setParams((current) => {
      const next = { ...Object.fromEntries(current), page: "1", ...values };
      return Object.entries(next).filter(([, value]) => value);
    }, { replace });
  }, [setParams]);
  useEffect(() => {
    const next = searchInput.trim();
    if (next === search) return undefined;
    const timer = setTimeout(() => {
      setDraft(null);
      set({ search: next }, true);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput, search, set]);

  function reset() {
    setDraft(null);
    setBranch(null);
    setParams({});
  }

  const items = request.data?.items ?? [];
  return <main className="admin-page admin-order-workspace">
    <AdminPageHeader title="Manajemen Pesanan" description="Pantau pesanan, pembayaran, dan pengiriman."
      action={<AdminButton variant="order-outline" disabled={request.loading || request.refreshing || badDates} onClick={request.reload}>
        <Icon name="refresh" size={17} />
        {request.refreshing ? "Memperbarui…" : "Muat ulang"}
      </AdminButton>} />
    <section className="admin-orders-metrics" aria-label="Ringkasan hasil filter" aria-busy={request.loading || request.refreshing}>
      {metrics.map(([label, key, icon]) => <AdminPanel className="admin-order-metric" data-metric={key} key={key}>
        <span className="admin-order-metric-icon"><Icon name={icon} size={22} /></span>
        <div className="admin-order-metric-value"><span>{label}</span>
          {request.loading ? <span className="admin-order-placeholder admin-order-placeholder--metric" aria-hidden="true" />
            : <strong>{summary?.[key]?.toLocaleString("id-ID") ?? "—"}</strong>}
        </div>
      </AdminPanel>)}
    </section>
    <AdminPanel className="admin-order-section admin-order-list">
      <header className="admin-order-list-heading"><h2>Daftar pesanan</h2>
        <span role="status">{request.loading ? "Memuat pesanan…" : request.refreshing ? "Memperbarui daftar…"
          : summary ? `${summary.total.toLocaleString("id-ID")} pesanan` : ""}</span>
      </header>
      <form className="admin-order-section admin-order-toolbar" onSubmit={(event) => {
        event.preventDefault();
        if (searchInput.trim() !== search) {
          setDraft(null);
          set({ search: searchInput.trim() }, true);
        }
      }}>
        <div className="admin-order-filters">
          <div className="admin-order-search">
            <CatalogField name="search" label="Kode pesanan">{(attrs) => <div className="admin-order-search-input">
              <Icon name="search" size={17} />
              <input {...attrs} ref={searchRef} type="search" maxLength={100} placeholder="Cari kode pesanan"
                value={searchInput} onChange={(event) => setDraft({ source: search, value: event.target.value })} />
              {searchInput && <AdminButton className="admin-order-search-clear" aria-label="Hapus pencarian kode pesanan" onClick={() => {
                searchRef.current?.focus();
                setDraft(null);
                if (search) set({ search: "" }, true);
              }}><Icon name="close" size={16} /></AdminButton>}
            </div>}</CatalogField>
          </div>
          <FilterSelect name="status" label="Status pesanan" options={orderLabels} value={query.status} onChange={set} />
          <FilterSelect name="paymentStatus" label="Pembayaran" options={paymentLabels} value={query.paymentStatus} onChange={set} />
          <div className="admin-order-branch-field">
            <span>Cabang</span>
            <BranchFilter value={query.branchId ?? ""} selected={branch?.id === query.branchId ? branch : null}
              onChange={(item) => { setBranch(item); set({ branchId: item?.id }); }} />
          </div>
        </div>
        <div className="admin-order-filter-tools">
          <AdminButton variant="order-outline" aria-expanded={advancedOpen} aria-controls={advancedId}
            onClick={() => setAdvancedOpen(!advancedOpen)}><Icon name="filter" size={17} />
            Filter Lanjutan{advancedCount > 0 && <span>{advancedCount} aktif</span>}
            {badDates && <span>Periksa tanggal</span>}
          </AdminButton>
          {(filtered || searchInput || query.page > 1) && <AdminButton variant="order-outline" onClick={reset}>
            Reset Filter
          </AdminButton>}
        </div>
        <div id={advancedId} hidden={!advancedOpen}>
          <div className="admin-order-filters admin-order-filters--advanced">
            <FilterSelect name="fulfillmentMethod" label="Pengiriman" options={fulfillmentLabels}
              value={query.fulfillmentMethod} onChange={set} />
            <CatalogField name="from" type="date" label="Dari tanggal (WIB)" value={query.from ?? ""}
              onChange={(event) => set({ from: event.target.value })} />
            <CatalogField name="to" type="date" label="Sampai tanggal (WIB)" value={query.to ?? ""}
              error={badDates ? "Tanggal akhir tidak boleh sebelum tanggal awal." : undefined}
              onChange={(event) => set({ to: event.target.value })} />
          </div>
        </div>
      </form>
      {badDates ? <AdminEmptyState title="Rentang tanggal tidak valid" message="Periksa tanggal pada filter lanjutan." />
        : request.error ? <AdminEmptyState title="Pesanan gagal dimuat" message={request.error.message}
          action={<AdminButton onClick={request.reload}>Coba lagi</AdminButton>} />
        : request.loading || items.length ? <OrderResults items={items} search={params.toString()}
          loading={request.loading} refreshing={request.refreshing} />
        : request.data && <AdminEmptyState title={summary?.total ? "Halaman ini kosong" : filtered ? "Tidak ada pesanan yang cocok" : "Belum ada pesanan"}
          message={summary?.total ? "Kembali ke halaman pertama untuk melihat pesanan." : filtered ? "Ubah pencarian atau filter." : "Pesanan baru akan muncul di sini."}
          action={summary?.total ? <AdminButton onClick={() => set({ page: "1" })}>Halaman pertama</AdminButton>
            : filtered ? <AdminButton onClick={reset}>Reset filter</AdminButton> : undefined} />}
      <CatalogPagination meta={request.data?.meta} onPage={(page) => set({ page: String(page) })} />
    </AdminPanel>
  </main>;
}
