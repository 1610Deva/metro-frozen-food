import Loading from "../../components/Loading";
import { Fragment, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import Icon from "../../components/Icon";
import AdminInventoryAdjustment from "./AdminInventoryAdjustment";
import AdminCategoryPicker from "./AdminCategoryPicker";
import AdminMetricCard from "./AdminMetricCard";
import { CatalogField, CatalogPagination, ListFeedback, ResultNotice } from "./AdminCatalogUi";
import { BranchFilter, InventoryPairPicker, InventoryProduct, InventoryTabs, ProductSearch, StockBadge } from "./AdminInventoryUi";
import { inventoryPath, labelBranch, stockLabels, useInventoryFilters } from "./admin-inventory";
import { scopedStockTotal, stockAction } from "./inventory-presentation";
import { AdminButton, AdminDataTable, AdminEmptyState, AdminPageHeader, AdminPanel } from "./AdminUi";
import { useCatalogRead } from "./useAdminCatalog";
import { usePendingStockPairs } from "./useStockMutation";

const defaults = { search: "", page: 1, productStatus: "active" };
const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const number = new Intl.NumberFormat("id-ID");
const units = (quantity) => quantity === null ? "—" : `${number.format(quantity)} unit`;

function InventorySummary({ summary, branch, count }) {
  if (!summary) return null;
  const scope = branch ? "produk" : "pasangan stok";
  const total = summary.units == null ? null : BigInt(summary.units);
  return <section aria-label="Ringkasan inventaris">
    <div className="admin-kpi-grid admin-stock-metrics">
      <AdminMetricCard label="Total Stok" value={total} unit="unit tercatat" icon="box" tone="navy" />
      <AdminMetricCard label="Stok Menipis" value={summary.lowStock} unit={scope} icon="warning"
        tone={summary.lowStock > 0 ? "warning" : "neutral"} />
      <AdminMetricCard label="Stok Habis" value={summary.outOfStock} unit={scope} icon="inventory"
        tone={summary.outOfStock > 0 ? "danger" : "neutral"} />
      <AdminMetricCard label="Belum Diatur" value={summary.unconfigured} unit={scope} icon="plus" />
    </div>
    <p className="admin-inventory-scope">{branch ? labelBranch(branch) : `${count} cabang aktif pada halaman ini`} · Semua hasil filter sebelum paginasi produk.</p>
  </section>;
}

function PairAction({ branch, product, stock, onPick }) {
  const label = stockAction(branch, product, stock);
  return label ? <AdminButton variant={stock.id === null ? "primary" : "secondary"}
    onClick={() => onPick(branch.id, product.id)}>{label}</AdminButton>
    : <small>{!branch?.isActive ? "Cabang nonaktif" : !product.isActive ? "Produk nonaktif" : "Data stok belum tersedia"}</small>;
}

function BranchDetails({ product, stocks, branches, id, onPick }) {
  return <ul className="admin-inventory-branch-list" id={id} aria-label={`Stok cabang untuk ${product.name}`}>
    {branches.map((branch) => {
      const stock = stocks.find(({ branchId }) => branchId === branch.id);
      if (!stock) return null;
      return <li key={branch.id}>
        <div><strong>{labelBranch(branch)}</strong><small className="admin-cell-detail">{branch.code}</small></div>
        <strong>{units(stock.quantity)}</strong>
        <StockBadge status={stock.status} />
        <PairAction branch={branch} product={product} stock={stock} onPick={onPick} />
      </li>;
    })}
  </ul>;
}

function InventoryView({ branchId }) {
  const filters = useInventoryFilters(defaults);
  const [categoryName, setCategoryName] = useState("");
  const [selected, setSelected] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [pickingPair, setPickingPair] = useState(false);
  const [params] = useSearchParams();
  const choosingBranch = params.get("view") === "branch";
  const branchView = Boolean(branchId) || choosingBranch;
  const needsBranch = branchView && !branchId;
  const [notice, setNotice] = useState(null);
  const title = useRef(null);
  const pickerTrigger = useRef(null);
  const pendingPairs = usePendingStockPairs(branchId);
  const navigate = useNavigate();
  const { query, update } = filters;
  const request = useCatalogRead(branchId ? "inventory/branches/" + branchId : "inventory", query, { enabled: !needsBranch });
  const { branches = [], branchMeta, items = [], summary, meta } = request.data ?? {};
  const branch = branchId ? branches[0] : null;
  const filtered = filters.search || query.search || query.stockStatus || query.categoryId || query.productStatus !== "active";
  const pick = (branch, productId) => setSelected({ branchId: branch, productId });
  const closePicker = () => {
    setPickingPair(false);
    pickerTrigger.current?.focus();
  };

  return <main className="admin-page admin-inventory-workspace">
    <div ref={title} tabIndex={-1}>
      <AdminPageHeader title="Pengelolaan Stok" description="Pantau persediaan dan kelola stok per cabang."
        action={<AdminButton ref={pickerTrigger} variant="primary" aria-expanded={pickingPair}
          disabled={needsBranch || Boolean(branchId && !branch?.isActive)} onClick={() => setPickingPair(!pickingPair)}>Kelola Stok</AdminButton>} />
    </div>
    <InventoryTabs current={branchView ? "branch" : "overview"} branchId={branchId} />
    {branchView && <AdminPanel className="admin-inventory-context">
      <div className="admin-inventory-context-heading">
        <Icon name="store" size={20} aria-hidden="true" />
        <div>
          <h2>Cabang Terpilih</h2>
          {branch ? <p>{branch.code} · {branch.isActive ? "Aktif" : "Nonaktif"}</p> :
            <p>{needsBranch ? "Pilih cabang untuk melihat stoknya." : request.loading ? <Loading variant="inline" message="Memuat data cabang…" /> : "Cabang belum tersedia."}</p>}
        </div>
      </div>
      <BranchFilter value={branchId ?? ""} selected={branch} allLabel="Pilih cabang" allowClear={false}
        onChange={(next) => { if (next) navigate(inventoryPath + "/" + next.id); }} />
    </AdminPanel>}
    {pickingPair && !needsBranch && (!branchId || branch) && <InventoryPairPicker branch={branch} onPick={pick} onClose={closePicker} />}
    <ResultNotice notice={notice} />
    {pendingPairs.length > 0 && <section className="admin-inventory-scope" aria-label="Perubahan stok yang belum terselesaikan">
      <p>Periksa hasil perubahan sebelumnya.</p>
      <div className="admin-catalog-inline">{pendingPairs.map((id) => <AdminButton key={id} onClick={() => pick(branchId, id)}>
        Periksa {items.find(({ product }) => product.id === id)?.product.sku ?? id.slice(0, 8)}
      </AdminButton>)}</div>
    </section>}
    {!needsBranch && <><InventorySummary summary={summary} branch={branch} count={branches.length} />
    <AdminPanel className="admin-inventory-panel">
      <div className="admin-inventory-section-title">
        <h2>Persediaan Produk</h2>{meta && <span>{number.format(meta.total)} produk cocok</span>}
      </div>
      <div className="admin-stock-toolbar">
        <ProductSearch filters={filters} />
        <AdminCategoryPicker allowAll value={query.categoryId ?? ""} selectedName={categoryName} onChange={(id, name) => {
          setCategoryName(name);
          update({ categoryId: id || undefined });
        }} />
        <CatalogField name="stockStatus" label="Kondisi stok">{(attrs) =>
          <select {...attrs} value={query.stockStatus ?? ""} onChange={(event) => update({ stockStatus: event.target.value || undefined })}>
            <option value="">Semua kondisi</option>
            {Object.entries(stockLabels).map(([value, title]) => <option key={value} value={value}>{title}</option>)}
          </select>}
        </CatalogField>
        <CatalogField name="productStatus" label="Status produk">{(attrs) =>
          <select {...attrs} value={query.productStatus} onChange={(event) => update({ productStatus: event.target.value })}>
            <option value="active">Aktif</option><option value="inactive">Nonaktif</option><option value="all">Semua status</option>
          </select>}
        </CatalogField>
        {filtered && <AdminButton onClick={() => { filters.reset(); setCategoryName(""); setExpanded(null); }}>Reset Filter</AdminButton>}
      </div>
      <ListFeedback request={request} empty={items.length === 0}>
        <AdminDataTable className="admin-inventory-table" label="Persediaan produk" columns={branchId
          ? ["Produk / SKU", "Kategori", "Stok", "Minimum", "Kondisi", "Aksi"]
          : ["Produk / SKU", "Kategori", "Minimum", "Stok Tercatat di Cakupan Ini", "Cabang dengan Stok", "Aksi"]}>
          {items.map(({ product, stocks }) => {
            const stock = stocks[0];
            const isOpen = expanded === product.id;
            const detailsId = "inventory-detail-" + product.id;
            return <Fragment key={product.id}><tr>
              <td><InventoryProduct product={product} /></td>
              <td data-label="Kategori">{product.category.name}</td>
              {branchId ? <>
                <td data-label="Stok" className="admin-inventory-number">{units(stock.quantity)}</td>
                <td data-label="Minimum" className="admin-inventory-number">{number.format(product.lowStockThreshold)}</td>
                <td data-label="Kondisi"><StockBadge status={stock.status} /></td>
                <td><PairAction branch={branch} product={product} stock={stock} onPick={pick} /></td>
              </> : <>
                <td data-label="Minimum" className="admin-inventory-number">{number.format(product.lowStockThreshold)}</td>
                <td data-label="Stok di cakupan ini" className="admin-inventory-number">{units(scopedStockTotal(stocks))}</td>
                <td data-label="Cabang dengan stok">{stocks.filter(({ quantity }) => quantity > 0).length} dari {stocks.length}</td>
                <td><AdminButton aria-expanded={isOpen} aria-controls={isOpen ? detailsId : undefined}
                  aria-label={`${isOpen ? "Tutup detail stok" : "Detail stok"} ${product.name}`}
                  disabled={!stocks.length} onClick={() => setExpanded(isOpen ? null : product.id)}>
                  {isOpen ? "Tutup Detail" : "Detail Stok"}
                </AdminButton></td>
              </>}
            </tr>
            {!branchId && isOpen && <tr className="admin-inventory-expanded"><td colSpan={6}>
              <BranchDetails product={product} stocks={stocks} branches={branches} id={detailsId} onPick={pick} />
            </td></tr>}</Fragment>;
          })}
        </AdminDataTable>
      </ListFeedback>
      <CatalogPagination meta={meta} onPage={(page) => { setExpanded(null); update({ page }); }} />
      {branchMeta && (branchMeta.totalPages > 1 || branchMeta.page > 1) && <nav className="admin-catalog-inline admin-catalog-pages" aria-label="Halaman cabang aktif">
        <AdminButton disabled={branchMeta.page <= 1} onClick={() => { setExpanded(null); update({ branchPage: branchMeta.page - 1 }); }}>Cabang sebelumnya</AdminButton>
        <span>Halaman cabang {branchMeta.page} dari {branchMeta.totalPages}</span>
        <AdminButton disabled={branchMeta.page >= branchMeta.totalPages} onClick={() => { setExpanded(null); update({ branchPage: branchMeta.page + 1 }); }}>Cabang berikutnya</AdminButton>
      </nav>}
      <p className="admin-inventory-scope">Data stok sintetis digunakan untuk simulasi.</p>
    </AdminPanel></>}
    {selected && <AdminInventoryAdjustment key={selected.branchId + ":" + selected.productId} {...selected}
      onClose={() => setSelected(null)} onSaved={(movement) => {
        setSelected(null);
        request.reload();
        setNotice({ message: `Pergerakan dikonfirmasi. Stok saat perubahan: ${number.format(movement.stockAfter)} unit.` });
        requestAnimationFrame(() => title.current?.focus());
      }} />}
  </main>;
}

function LegacyInventoryRoute({ slug }) {
  const request = useCatalogRead("inventory/branches/by-slug/" + encodeURIComponent(slug));
  if (request.data) return <Navigate replace to={inventoryPath + "/" + request.data.id} />;
  return <main className="admin-page admin-inventory-workspace"><AdminPageHeader title="Pengelolaan Stok" />
    <InventoryTabs current="branch" branchId={slug} /><AdminPanel className="admin-inventory-panel">
      {request.error?.status === 404 ? <AdminEmptyState title="Cabang tidak ditemukan"
        message="Tautan lama tidak menunjuk ke satu cabang aktif."
        action={<Link className="admin-button" to={inventoryPath + "?view=branch"}>Pilih Cabang</Link>} /> :
        <ListFeedback request={request} />}
    </AdminPanel>
  </main>;
}

export default function AdminInventoryPage() {
  const { branchSlug } = useParams();
  if (branchSlug && !uuid.test(branchSlug)) return <LegacyInventoryRoute slug={branchSlug} />;
  return <InventoryView branchId={branchSlug} />;
}
