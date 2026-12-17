import Loading from "../../components/Loading";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { AdminButton, AdminStatus } from "./AdminUi";
import AdminCatalogImage from "./AdminCatalogImage";
import { CatalogField, CatalogPagination, ListFeedback } from "./AdminCatalogUi";
import { useCatalogRead } from "./useAdminCatalog";
import { inventoryPath, labelBranch, stockLabels, useInventoryFilters } from "./admin-inventory";

export function InventoryTabs({ current, branchId }) {
  const tabs = [
    ["overview", "Ringkasan Stok", inventoryPath],
    ["branch", "Stok per Cabang", branchId ? inventoryPath + "/" + branchId : inventoryPath + "?view=branch"],
    ["history", "Riwayat Pergerakan Stok", inventoryPath + "/movements"],
  ];
  return <nav className="admin-inventory-tabs" aria-label="Navigasi inventaris">
    {tabs.map(([key, label, to]) => <Link key={key} to={to}
      className={`admin-inventory-tabs__item${current === key ? " is-active" : ""}`}
      aria-current={current === key ? "page" : undefined}>{label}</Link>)}
  </nav>;
}

export function InventoryProduct({ product, image = true }) {
  return <div className={image ? "admin-inventory-product" : "admin-inventory-product-copy"}>
    {image && <AdminCatalogImage key={product.imageUrl} src={product.imageUrl} />}
    <div className="admin-inventory-product-copy">
      <strong>{product.name}</strong>
      <small>{product.sku}{!product.isActive && " · Nonaktif"}</small>
    </div>
  </div>;
}

const selectorDefaults = { search: "", page: 1 };

export function InventoryPairPicker({ branch, onPick, onClose }) {
  const [chosenBranch, setChosenBranch] = useState(null);
  const [product, setProduct] = useState(null);
  const filters = useInventoryFilters(selectorDefaults);
  const request = useCatalogRead("products", { ...filters.query, limit: 8, status: "active" });
  const selectedBranch = branch ?? chosenBranch;
  return <section className="admin-inventory-picker" aria-label="Pilih pasangan stok">
    <h2>Pilih produk dan cabang</h2>
    {branch ? <p>Cabang: {labelBranch(branch)}</p> :
      <BranchFilter activeOnly value={chosenBranch?.id ?? ""} selected={chosenBranch}
        allLabel="Pilih cabang aktif" onChange={setChosenBranch} />}
    <ProductSearch filters={filters} />
    <ListFeedback request={request} empty={!request.data?.items.length}>
      <CatalogField name="inventoryProduct" label="Produk aktif">{(attrs) =>
        <select {...attrs} value={product?.id ?? ""} onChange={(event) =>
          setProduct(request.data.items.find(({ id }) => id === event.target.value) ?? null)}>
          <option value="">Pilih produk aktif</option>
          {product && !request.data.items.some(({ id }) => id === product.id) &&
            <option value={product.id}>{product.name} · {product.sku}</option>}
          {request.data.items.map(({ id, name, sku }) => <option key={id} value={id}>{name} · {sku}</option>)}
        </select>}
      </CatalogField>
    </ListFeedback>
    <CatalogPagination meta={request.data?.meta} onPage={(page) => filters.update({ page })} />
    <div className="admin-catalog-inline">
      <AdminButton onClick={onClose}>Batal</AdminButton>
      <AdminButton variant="primary" disabled={!selectedBranch?.isActive || !product?.isActive}
        onClick={() => onPick(selectedBranch.id, product.id)}>Buka Pengaturan Stok</AdminButton>
    </div>
  </section>;
}

export function ProductSearch({ filters }) {
  return <CatalogField label="Cari produk" name="search" type="search" maxLength={100}
    value={filters.search} onChange={(event) => filters.setSearch(event.target.value)} placeholder="Nama atau SKU" />;
}

export function BranchFilter({ value, selected, onChange, allLabel = "Semua cabang", activeOnly = false, allowClear = true }) {
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const picker = useRef(null);
  const trigger = useRef(null);
  const request = useCatalogRead("branches", { page, limit: 12, status: activeOnly ? "active" : "all" }, { enabled: open });
  const options = request.data?.items ?? [];
  const meta = request.data?.meta;
  const current = selected ?? options.find((branch) => branch.id === value);
  const label = current ? labelBranch(current) : value ? "Ganti cabang" : allLabel;
  function close() {
    picker.current.open = false;
    setOpen(false);
  }
  function choose(branch) {
    close();
    trigger.current?.focus();
    if ((branch?.id ?? "") !== value) onChange(branch);
  }
  function goToPage(next) {
    trigger.current?.focus();
    setPage(next);
  }
  useEffect(() => {
    if (!open) return;
    function onOutsidePointer(event) {
      if (!picker.current?.contains(event.target)) {
        if (picker.current) picker.current.open = false;
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onOutsidePointer);
    return () => document.removeEventListener("pointerdown", onOutsidePointer);
  }, [open]);
  return <div className="admin-inventory-branch-picker">
    <details ref={picker} onToggle={(event) => setOpen(event.currentTarget.open)}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !picker.current.open) return;
        event.preventDefault();
        close();
        trigger.current?.focus();
      }}>
      <summary ref={trigger} aria-label={`Cabang: ${label}`}><span>{label}</span></summary>
      <div className="admin-branch-dropdown" aria-label="Pilihan cabang">
        {allowClear && <button type="button" aria-current={!value ? "true" : undefined} onClick={() => choose(null)}>{allLabel}</button>}
        {options.map((branch) => <button type="button" key={branch.id} aria-current={branch.id === value ? "true" : undefined}
          onClick={() => choose(branch)}>{labelBranch(branch)} · {branch.code}</button>)}
        {request.error && <AdminButton onClick={() => { trigger.current?.focus(); request.reload(); }}>Muat ulang cabang</AdminButton>}
        {request.loading && <small><Loading variant="inline" message="Memuat pilihan cabang…" /></small>}
        {!request.loading && !request.error && options.length === 0 && <small>Tidak ada cabang pada halaman ini.</small>}
        {(page > 1 || meta?.totalPages > 1) && <div className="admin-branch-dropdown-pages">
          <AdminButton disabled={page <= 1 || request.loading} onClick={() => goToPage(page - 1)}>Sebelumnya</AdminButton>
          <span>Hal. {page}{meta ? ` / ${meta.totalPages}` : ""}</span>
          <AdminButton disabled={!meta || page >= meta.totalPages} onClick={() => goToPage(page + 1)}>Berikutnya</AdminButton>
        </div>}
      </div>
    </details>
  </div>;
}

export function StockBadge({ status }) {
  const variants = { OUT_OF_STOCK: "danger", LOW_STOCK: "warning", IN_STOCK: "success" };
  return <AdminStatus variant={variants[status] ?? "neutral"}>{stockLabels[status]}</AdminStatus>;
}
