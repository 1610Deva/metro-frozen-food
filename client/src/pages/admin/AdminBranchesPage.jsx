import { useState } from "react";
import { Link } from "react-router";
import { branchLabel } from "../../utils/branch-display";
import AdminCatalogDialog from "./AdminCatalogDialog";
import {
  ActiveBadge, CatalogCounts, CatalogField, CatalogPagination, CatalogSearch,
  ListFeedback, ResultNotice, StatusFilter,
} from "./AdminCatalogUi";
import { AdminButton, AdminDataTable, AdminPageHeader, AdminPanel } from "./AdminUi";
import { useCatalogRead } from "./useAdminCatalog";

function branchInput(form, item) {
  const values = Object.fromEntries([...form].map(([key, value]) => [key, value.trim()]));
  if (!item) return { ...values, isActive: values.isActive === "true" };
  return Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== item[key]));
}

function BranchFields({ item, errors }) {
  return <>
    <CatalogField label="Kode" name="code" required maxLength={30} defaultValue={item?.code} error={errors.code} />
    <CatalogField label="Nama cabang" name="name" required maxLength={150} defaultValue={item?.name} error={errors.name} />
    <CatalogField label="Alamat" name="address" error={errors.address}>{(attrs) =>
      <textarea {...attrs} required maxLength={1000} defaultValue={item?.address} />}
    </CatalogField>
    <CatalogField label="Lintang" name="latitude" required inputMode="decimal" pattern="-?[0-9]{1,3}(\.[0-9]{1,7})?"
      defaultValue={item?.latitude} error={errors.latitude} />
    <CatalogField label="Bujur" name="longitude" required inputMode="decimal" pattern="-?[0-9]{1,3}(\.[0-9]{1,7})?"
      defaultValue={item?.longitude} error={errors.longitude} />
    {!item && <CatalogField label="Status awal" name="isActive" error={errors.isActive}>{(attrs) =>
      <select {...attrs} defaultValue="false"><option value="false">Nonaktif</option><option value="true">Aktif</option></select>}
    </CatalogField>}
  </>;
}

export default function AdminBranchesPage() {
  const [query, setQuery] = useState({ status: "all", page: 1 });
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState(null);
  const request = useCatalogRead("branches", query);
  const update = (fields) => setQuery((prev) => ({ ...prev, page: 1, ...fields }));
  const item = dialog?.item;
  const kind = dialog?.kind;
  const labels = { create: "Tambah Cabang", edit: "Edit Cabang", delete: "Hapus Cabang",
    toggle: item?.isActive ? "Nonaktifkan Cabang" : "Aktifkan Cabang" };
  function finish(message, error = false) {
    setDialog(null);
    setNotice({ message, error });
    if (!error && kind === "delete") update({ page: 1 });
    request.reload();
  }

  return <main className="admin-page admin-branches-page">
    <AdminPageHeader title="Manajemen Cabang" description="Kelola cabang aktif dan nonaktif. Cabang demo tetap diberi label; stok saat ini merupakan simulasi."
      action={<AdminButton variant="primary" disabled={request.loading || Boolean(request.error)}
        onClick={() => setDialog({ kind: "create" })}>Tambah Cabang</AdminButton>} />
    <ResultNotice notice={notice} />
    <CatalogCounts summary={request.data?.summary} label="Cabang" />
    <AdminPanel>
      <CatalogSearch placeholder="Cari kode, nama, atau alamat" onSearch={(search) => update({ search })}>
        <StatusFilter value={query.status} onChange={(status) => update({ status })} />
      </CatalogSearch>
      <ListFeedback request={request} empty={!request.data?.items.length}>
        <AdminDataTable columns={["KODE / CABANG", "ALAMAT", "KOORDINAT", "STATUS", "TINDAKAN"]} label="Daftar cabang">
          {request.data?.items.map((row) => <tr key={row.id}>
            <td><strong>{branchLabel(row)}</strong><small className="admin-cell-detail">{row.code}</small></td>
            <td>{row.address}</td><td>{row.latitude}<br />{row.longitude}</td><td><ActiveBadge active={row.isActive} /></td>
            <td><div className="admin-catalog-inline">
              <AdminButton onClick={() => setDialog({ kind: "edit", item: row })}>Edit</AdminButton>
              <AdminButton onClick={() => setDialog({ kind: "toggle", item: row })}>{row.isActive ? "Nonaktifkan" : "Aktifkan"}</AdminButton>
              {row.canDelete ? <AdminButton onClick={() => setDialog({ kind: "delete", item: row })}>Hapus</AdminButton> :
                <small>Hapus tidak tersedia. Cabang memiliki riwayat atau stok.</small>}
              {row.isActive && <Link className="admin-text-link" to={`/admin/inventory/${row.id}`}>Lihat stok</Link>}
            </div></td>
          </tr>)}
        </AdminDataTable>
      </ListFeedback>
      <CatalogPagination meta={request.data?.meta} onPage={(page) => update({ page })} />
    </AdminPanel>
    {dialog && <AdminCatalogDialog title={labels[kind]} resource="branches" item={item}
      method={kind === "create" ? "POST" : kind === "delete" ? "DELETE" : "PATCH"}
      buildInput={kind === "delete" ? undefined : (form) => kind === "toggle" ? { isActive: !item.isActive } : branchInput(form, item)}
      fields={["create", "edit"].includes(kind) ? (errors) => <BranchFields item={item} errors={errors} /> : undefined}
      actionLabel={["create", "edit"].includes(kind) ? "Simpan" : labels[kind]}
      onClose={() => setDialog(null)} onSaved={() => finish("Perubahan cabang berhasil disimpan.")}
      onRefresh={() => { setDialog(null); request.reload(); }}>
      {kind === "delete" && <p>Hapus permanen {branchLabel(item)}? Aksi ini hanya tersedia untuk cabang tanpa stok, pesanan, atau batch.</p>}
      {kind === "toggle" && <p>{branchLabel(item)}. Cabang nonaktif tidak bisa dipilih untuk pesanan baru. Pesanan atau batch yang masih terbuka akan menghalangi penonaktifan.</p>}
    </AdminCatalogDialog>}
  </main>;
}
