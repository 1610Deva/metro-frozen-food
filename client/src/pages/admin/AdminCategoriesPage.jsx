import { useState } from "react";
import AdminCatalogDialog from "./AdminCatalogDialog";
import { CatalogField, CatalogPagination, CatalogSearch, ListFeedback, ResultNotice } from "./AdminCatalogUi";
import { AdminButton, AdminDataTable, AdminPageHeader, AdminPanel } from "./AdminUi";
import { useCatalogRead } from "./useAdminCatalog";

export default function AdminCategoriesPage() {
  const [query, setQuery] = useState({ page: 1 });
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState(null);
  const request = useCatalogRead("categories", query);
  const item = dialog?.item;
  const deleting = dialog?.kind === "delete";
  function finish(message, error = false) {
    setDialog(null);
    setNotice({ message, error });
    if (!error && deleting) setQuery((prev) => ({ ...prev, page: 1 }));
    request.reload();
  }

  return <main className="admin-page">
    <AdminPageHeader title="Manajemen Kategori" description="Kelola kategori katalog dan lihat jumlah produk yang menggunakannya."
      action={<AdminButton variant="primary" disabled={request.loading || Boolean(request.error)}
        onClick={() => setDialog({ kind: "create" })}>Tambah Kategori</AdminButton>} />
    <ResultNotice notice={notice} />
    <AdminPanel>
      <CatalogSearch placeholder="Cari nama kategori" onSearch={(search) => setQuery({ search, page: 1 })} />
      <ListFeedback request={request} empty={!request.data?.items.length}>
        <AdminDataTable columns={["KATEGORI", "JUMLAH PRODUK", "TINDAKAN"]} label="Daftar kategori">
          {request.data?.items.map((row) => <tr key={row.id}>
            <td><strong>{row.name}</strong></td>
            <td>{row.productCount}</td>
            <td><div className="admin-catalog-inline">
              <AdminButton onClick={() => setDialog({ kind: "edit", item: row })}>Edit</AdminButton>
              {row.productCount === 0 ? <AdminButton onClick={() => setDialog({ kind: "delete", item: row })}>Hapus</AdminButton> :
                <small>Hapus tidak tersedia. Kategori masih dipakai produk.</small>}
            </div></td>
          </tr>)}
        </AdminDataTable>
      </ListFeedback>
      <CatalogPagination meta={request.data?.meta} onPage={(page) => setQuery((prev) => ({ ...prev, page }))} />
    </AdminPanel>
    {dialog && <AdminCatalogDialog title={deleting ? "Hapus Kategori" : item ? "Edit Kategori" : "Tambah Kategori"}
      resource="categories" item={item} method={deleting ? "DELETE" : item ? "PATCH" : "POST"}
      actionLabel={deleting ? "Hapus Permanen" : "Simpan"}
      buildInput={deleting ? undefined : (form) => {
        const name = form.get("name").trim();
        return item?.name === name ? {} : { name };
      }}
      fields={deleting ? undefined : (errors) =>
        <CatalogField label="Nama kategori" name="name" required maxLength={100} defaultValue={item?.name} error={errors.name} />}
      onClose={() => setDialog(null)} onSaved={() => finish("Perubahan kategori berhasil disimpan.")}
      onRefresh={() => { setDialog(null); request.reload(); }}>
      {deleting && <p>Hapus permanen kategori {item.name}? Kategori yang masih dipakai produk tidak dapat dihapus.</p>}
    </AdminCatalogDialog>}
  </main>;
}
