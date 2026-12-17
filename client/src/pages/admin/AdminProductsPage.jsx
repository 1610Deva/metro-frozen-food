import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { formatRupiah } from "../../utils/currency";
import AdminCatalogDialog from "./AdminCatalogDialog";
import AdminCatalogImage from "./AdminCatalogImage";
import AdminCategoryPicker from "./AdminCategoryPicker";
import {
  ActiveBadge, CatalogCounts, CatalogField, CatalogPagination,
  ListFeedback, ResultNotice, StatusFilter,
} from "./AdminCatalogUi";
import { AdminButton, AdminDataTable, AdminPageHeader, AdminPanel } from "./AdminUi";
import { useCatalogRead } from "./useAdminCatalog";

const initialQuery = { page: 1, status: "all", sort: "name_asc", search: "" };

export default function AdminProductsPage() {
  const location = useLocation();
  const [query, setQuery] = useState(initialQuery);
  const [search, setSearch] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState(location.state?.notice ?? null);
  const request = useCatalogRead("products", query);
  const update = (fields) => setQuery((prev) => ({ ...prev, page: 1, ...fields }));
  const filterActive = Boolean(search || query.search || query.categoryId ||
    query.status !== initialQuery.status || query.sort !== initialQuery.sort);
  useEffect(() => {
    const timer = setTimeout(() => {
      const term = search.trim();
      setQuery((previous) => previous.search === term ? previous : { ...previous, search: term, page: 1 });
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);
  function finish(message, error = false) {
    setSelected(null);
    setNotice({ message, error });
    request.reload();
  }
  return <main className="admin-page">
    <AdminPageHeader title="Manajemen Produk" description="Kelola katalog dan ketersediaan produk untuk pelanggan."
      action={request.loading || request.error
        ? <AdminButton variant="primary" disabled>Tambah Produk</AdminButton>
        : <Link className="admin-button admin-button--primary" to="/admin/products/new">Tambah Produk</Link>} />
    <ResultNotice notice={notice} />
    <CatalogCounts summary={request.data?.summary} label="Produk" />
    <AdminPanel>
      <div className="admin-product-toolbar">
        <CatalogField label="Cari produk" name="search" type="search" value={search} maxLength={100}
          placeholder="Nama produk atau SKU" onChange={(event) => setSearch(event.target.value)} />
        <AdminCategoryPicker allowAll includeUncategorized value={query.categoryId ?? ""} selectedName={categoryName}
          onChange={(id, name) => { setCategoryName(name); update({ categoryId: id || undefined }); }} />
        <StatusFilter value={query.status} onChange={(status) => update({ status })} />
        <CatalogField name="sort" label="Urutkan">{(attrs) =>
          <select {...attrs} value={query.sort} onChange={(event) => update({ sort: event.target.value })}>
            <option value="name_asc">Nama A–Z</option><option value="name_desc">Nama Z–A</option>
            <option value="price_asc">Harga terendah</option><option value="price_desc">Harga tertinggi</option>
            <option value="newest">Terbaru</option>
          </select>}
        </CatalogField>
        {filterActive && <AdminButton onClick={() => {
          setSearch(""); setCategoryName(""); setQuery(initialQuery);
        }}>Reset Filter</AdminButton>}
      </div>
      <ListFeedback request={request} empty={!request.data?.items.length}>
        <AdminDataTable columns={["PRODUK / SKU", "KATEGORI", "HARGA", "STATUS", "TINDAKAN"]} label="Daftar produk">
          {request.data?.items.map((item) => <tr key={item.id}>
            <td><div className="admin-catalog-inline">
              <AdminCatalogImage key={item.imageUrl} src={item.imageUrl} />
              <div><strong>{item.name}</strong><small className="admin-cell-detail">{item.sku}</small></div>
            </div></td>
            <td>{item.isUncategorized ? <strong>Belum Dikategorikan</strong> : item.category.name}</td>
            <td>{formatRupiah(item.price)}</td>
            <td><ActiveBadge active={item.isActive} /></td>
            <td><div className="admin-catalog-inline">
              <Link className="admin-button" to={`/admin/products/${item.id}/edit`}>Edit</Link>
              <AdminButton onClick={() => setSelected(item)}>{item.isActive ? "Nonaktifkan" : "Aktifkan"}</AdminButton>
            </div></td>
          </tr>)}
        </AdminDataTable>
      </ListFeedback>
      <CatalogPagination meta={request.data?.meta} onPage={(page) => update({ page })} />
    </AdminPanel>
    {selected && <AdminCatalogDialog title={selected.isActive ? "Nonaktifkan Produk" : "Aktifkan Produk"}
      resource="products" method="PATCH" item={selected} actionLabel={selected.isActive ? "Nonaktifkan" : "Aktifkan"}
      buildInput={() => ({ isActive: !selected.isActive })} onClose={() => setSelected(null)}
      onSaved={() => finish("Status produk diperbarui.")} onRefresh={() => { setSelected(null); request.reload(); }}>
      <p>{selected.name}. Produk aktif hanya dapat dipesan pada cabang dengan stok tersedia.</p>
    </AdminCatalogDialog>}
  </main>;
}
