import { useEffect, useState } from "react";
import Icon from "../../components/Icon";
import AdminCatalogDialog from "./AdminCatalogDialog";
import AdminMetricCard from "./AdminMetricCard";
import { CatalogField, CatalogPagination, ListFeedback, ResultNotice } from "./AdminCatalogUi";
import { AdminButton, AdminDataTable, AdminEmptyState, AdminPageHeader, AdminPanel, AdminPanelHeader, AdminSkeleton, AdminStatus } from "./AdminUi";
import { useCatalogRead } from "./useAdminCatalog";

const numberFormat = new Intl.NumberFormat("id-ID");
const percentFormat = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 1 });
const sortOptions = {
  name_asc: "Nama A–Z",
  name_desc: "Nama Z–A",
  products_desc: "Produk terbanyak",
  products_asc: "Produk tersedikit",
};

function ProductShare({ row, total }) {
  const share = total > 0 ? Math.min(1, row.productCount / total) : 0;
  return <div className="admin-category-share" data-system={row.isSystem || undefined}>
    <div className="admin-category-share__values">
      <strong>{numberFormat.format(row.productCount)}</strong>
      {total !== undefined && <span>{percentFormat.format(share)}</span>}
    </div>
    {total !== undefined && <div className="admin-category-share__track" aria-hidden="true">
      <span style={{ width: `${share * 100}%` }} />
    </div>}
  </div>;
}

function DeleteCategoryDialog({ item, onClose, onSaved, onRefresh }) {
  const preview = useCatalogRead("categories/" + item.id + "/deletion-preview");
  const snapshot = preview.data;
  return <AdminCatalogDialog title="Hapus Kategori" resource="categories" method="DELETE"
    item={item} actionLabel="Hapus Kategori" submitDisabled={!snapshot}
    buildInput={() => ({ version: snapshot.version })}
    onClose={onClose} onRefresh={onRefresh}
    onSaved={({ reassignedProductCount }) => onSaved(reassignedProductCount
      ? `Kategori ${snapshot.name} dihapus. ${reassignedProductCount} produk dipindahkan ke Belum Dikategorikan.`
      : `Kategori ${snapshot.name} dihapus.`)}>
    <ListFeedback request={preview}>
      {snapshot && <>
        <p>Hapus kategori <strong>{snapshot.name}</strong>?</p>
        <p><strong>{snapshot.productCount} produk terdampak</strong>, termasuk produk nonaktif.</p>
        {snapshot.productCount > 0 && <p>Produk tersebut akan tampil sebagai Belum Dikategorikan. Anda dapat memilih kategori baru dari Manajemen Produk.</p>}
        <p>Produk, saldo stok, dan riwayat pesanan tetap tersimpan.</p>
      </>}
    </ListFeedback>
  </AdminCatalogDialog>;
}

export default function AdminCategoriesPage() {
  const [query, setQuery] = useState({ page: 1, search: "", sort: "name_asc" });
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState(null);
  const request = useCatalogRead("categories", { ...query, summary: "global" });
  const list = request.data;
  const summary = list?.summary;
  const item = dialog?.item;
  const deleting = dialog?.kind === "delete";
  useEffect(() => {
    const timer = setTimeout(() => {
      const term = search.trim();
      setQuery((previous) => previous.search === term ? previous : { ...previous, search: term, page: 1 });
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  function refresh() {
    setDialog(null);
    request.reload();
  }

  function finish(message) {
    setNotice({ message });
    setQuery((prev) => ({ ...prev, page: 1 }));
    refresh();
  }

  return <main className="admin-page admin-category-workspace">
    <AdminPageHeader title="Manajemen Kategori" description="Kelola pengelompokan produk di katalog."
      action={<AdminButton variant="primary" onClick={() => setDialog({ kind: "create" })}>
        <Icon name="plus" size={16} /> Tambah Kategori
      </AdminButton>} />
    <ResultNotice notice={notice} />
    <section className="admin-category-kpis" aria-label="Ringkasan Katalog">
      {request.loading ? <AdminSkeleton rows={1} label="Memuat Ringkasan Katalog" /> :
        request.error ? <p className="admin-catalog-summary__unavailable">Ringkasan belum tersedia.</p> :
        <div className="admin-kpi-grid">
          <AdminMetricCard label="Kategori Katalog" icon="inventory" value={summary?.regularCategories} tone="navy" />
          <AdminMetricCard label="Total Produk" icon="box" value={summary?.totalProducts} />
          <AdminMetricCard label="Belum Dikategorikan" icon="filter" value={summary?.uncategorizedProducts}
            tone={summary?.uncategorizedProducts > 0 ? "warning" : "neutral"} />
        </div>}
    </section>
    <AdminPanel className="admin-category-list">
      <AdminPanelHeader title="Daftar Kategori" />
      <div className="admin-category-toolbar">
        <CatalogField label="Cari kategori" name="categorySearch">{(attrs) => <div className="admin-category-search">
          <Icon name="search" size={17} />
          <input {...attrs} type="search" placeholder="Nama kategori" maxLength={100}
            value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>}</CatalogField>
        <CatalogField label="Urutkan" name="categorySort">{(attrs) =>
          <select {...attrs} value={query.sort} onChange={(event) => {
            const sort = event.target.value;
            setQuery((previous) => ({ ...previous, sort, search: search.trim(), page: 1 }));
          }}>
            {Object.entries(sortOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        }</CatalogField>
      </div>
      <ListFeedback request={request}>
        {list?.items.length === 0 ? <AdminEmptyState
          title={query.search ? "Kategori tidak ditemukan" : "Belum ada kategori"}
          message={query.search ? "Coba nama kategori lain atau kosongkan pencarian." : "Tambahkan kategori untuk mengelompokkan produk."} /> :
        <AdminDataTable className="admin-category-table" columns={["Kategori", "Jumlah Produk", "Tindakan"]} label="Daftar kategori">
          {list?.items.map((row) => <tr key={row.id}>
            <td><div className="admin-category-name">
              <span><Icon name="tag" size={19} /></span><strong>{row.name}</strong>
            </div></td>
            <td><ProductShare row={row} total={list.summary?.totalProducts} /></td>
            <td>{row.isSystem ? <AdminStatus><Icon name="lock" size={14} /> Kategori sistem</AdminStatus> : <div className="admin-category-actions">
              <AdminButton variant="category-edit" aria-label={`Edit kategori ${row.name}`}
                onClick={() => setDialog({ kind: "edit", item: row })}>Edit</AdminButton>
              <AdminButton variant="category-delete" aria-label={`Hapus kategori ${row.name}`}
                onClick={() => setDialog({ kind: "delete", item: row })}>Hapus</AdminButton>
            </div>}</td>
          </tr>)}
        </AdminDataTable>}
      </ListFeedback>
      <CatalogPagination meta={list?.meta} onPage={(page) => setQuery((prev) => ({ ...prev, page }))} />
    </AdminPanel>
    {deleting && <DeleteCategoryDialog item={item} onClose={() => setDialog(null)} onSaved={finish}
      onRefresh={refresh} />}
    {dialog && !deleting && <AdminCatalogDialog title={item ? "Edit Kategori" : "Tambah Kategori"}
      resource="categories" item={item} method={item ? "PATCH" : "POST"}
      buildInput={(form) => {
        const name = form.get("name").trim();
        return item?.name === name ? {} : { name };
      }}
      fields={(errors) =>
        <CatalogField label="Nama kategori" name="name" required maxLength={100} defaultValue={item?.name} error={errors.name} />}
      onClose={() => setDialog(null)} onSaved={() => finish("Perubahan kategori berhasil disimpan.")}
      onRefresh={refresh} />}
  </main>;
}
